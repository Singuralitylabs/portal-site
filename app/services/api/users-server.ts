import { MemberType, PendingUserType, PositionType, UserStatusType, UserType } from "@/app/types";
import { createServerSupabaseClient, getServerCurrentUser } from "./supabase-server";
import { PostgrestError, type AuthError } from "@supabase/supabase-js";
import { UUID } from "crypto";
import { USER_STATUS } from "@/app/constants/user";
import { checkContentPermissions } from "@/app/services/auth/permissions";
import { cache } from "react";

/**
 * usersテーブルから指定のauth_idのユーザーのステータスを取得する（サーバーサイド用）
 * @param param0 - パラメータオブジェクト
 * @param {string} param0.authId - ユーザーの認証ID
 * @returns { status: UserStatusType | null, error: PostgrestError | null } - ユーザーステータスとエラー
 */
export async function fetchUserStatusByIdInServer({
  authId,
}: {
  authId: UUID | string;
}): Promise<{ status: UserStatusType | null; error: PostgrestError | null }> {
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("users")
    .select("status")
    .eq("auth_id", authId)
    .eq("is_deleted", false)
    .maybeSingle();

  if (error || !data) {
    console.error("Supabase ユーザーステータス取得エラー:", error?.message || "No data found");
    return { status: null, error };
  }

  return { status: data.status, error: null };
}

/**
 * usersテーブルから指定のauth_idのユーザーの情報（id, role）を取得する（サーバーサイド用）
 * マスター管理画面を含む、サーバー側の権限判定前提となるユーザー情報取得で利用する。
 * @param param0 - パラメータオブジェクト
 * @param {string} param0.authId - ユーザーの認証ID（必須）
 * @returns { id: number, role: string, error: PostgrestError | null } - ユーザーID・ロールとエラー
 */
export async function fetchUserInfoByAuthId({
  authId,
}: {
  authId: string;
}): Promise<{ id: number; role: string; error: PostgrestError | null }> {
  return fetchUserInfoByAuthIdCached(authId);
}

/**
 * 同一リクエスト内（layout と page など）での重複クエリを防ぐため、
 * React の cache で authId 単位にメモ化する（引数は文字列のため参照比較に依存しない）
 */
const fetchUserInfoByAuthIdCached = cache(
  async (authId: string): Promise<{ id: number; role: string; error: PostgrestError | null }> => {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("users")
      .select("id, role")
      .eq("auth_id", authId)
      .eq("is_deleted", false)
      .maybeSingle();

    if (error || !data) {
      console.error("Supabase ユーザー情報取得エラー:", error?.message || "No data found");
      return { id: 0, role: "", error };
    }

    return { id: data.id, role: data.role, error: null };
  }
);

/**
 * 会員一覧を取得する
 * member_profiles ビュー（公開列のみ・active会員限定）経由で取得するため、
 * status/is_deleted のフィルタはビュー定義側に組み込み済み（issue #424）。
 * @returns { data: MemberType[] | null, error: PostgrestError | null } - 会員一覧とエラー
 */
export async function fetchActiveUsers(): Promise<{
  data: MemberType[] | null;
  error: PostgrestError | null;
}> {
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("member_profiles")
    .select(
      "id, display_name, bio, avatar_url, profile_image_path, x_url, facebook_url, instagram_url, github_url, portfolio_url, position_tags(positions(id, name, is_deleted, is_leadership))"
    )
    .eq("position_tags.positions.is_deleted", false);

  if (error) {
    console.error("Supabase 会員一覧取得エラー:", error.message);
    return { data: null, error };
  }

  if (!data) {
    return { data: null, error: null };
  }

  // Supabaseの型推論では positions が配列になるため、positions を単一オブジェクトに正規化
  const transformedData = data.map(user => ({
    id: user.id,
    display_name: user.display_name,
    bio: user.bio,
    avatar_url: user.avatar_url,
    profile_image_path: user.profile_image_path,
    x_url: user.x_url,
    facebook_url: user.facebook_url,
    instagram_url: user.instagram_url,
    github_url: user.github_url,
    portfolio_url: user.portfolio_url,
    position_tags: user.position_tags
      .filter(tag => {
        const positions = Array.isArray(tag.positions) ? tag.positions[0] : tag.positions;
        return positions?.is_deleted === false;
      })
      .map(tag => ({
        positions: Array.isArray(tag.positions) ? tag.positions[0] : tag.positions,
      })),
  }));

  // profile_image_path を持つユーザーの署名付きURLをサーバー側で一括生成（N+1対策）
  const uniquePaths = [
    ...new Set(
      transformedData.map(u => u.profile_image_path).filter((p): p is string => p != null)
    ),
  ].sort();
  const signedUrlMap = new Map<string, string>();
  if (uniquePaths.length > 0) {
    const { data: signedUrls, error: signedUrlError } = await supabase.storage
      .from("profile-images")
      .createSignedUrls(uniquePaths, 3600);
    if (signedUrlError) {
      // バッチ全体の失敗時は画像なしでフォールバックする
      console.error("署名付きURL一括生成エラー:", signedUrlError.message);
    } else {
      for (const item of signedUrls ?? []) {
        if (item.error || !item.signedUrl || !item.path) {
          // 個別要素の失敗はパスとエラー内容を記録したうえで、その画像だけ除外する
          console.error("署名付きURL個別生成エラー:", { path: item.path, message: item.error });
          continue;
        }
        signedUrlMap.set(item.path, item.signedUrl);
      }
    }
  }

  const dataWithUrls: MemberType[] = transformedData.map(user => ({
    ...user,
    profile_image_url: user.profile_image_path
      ? (signedUrlMap.get(user.profile_image_path) ?? null)
      : null,
  }));

  return { data: dataWithUrls, error: null };
}

/**
 * 承認待ちユーザー一覧を取得する
 * @returns { data: PendingUserType[] | null, error: PostgrestError | null } - 承認待ちユーザー一覧とエラー
 */
export async function fetchApprovalUsers(): Promise<{
  data: PendingUserType[] | null;
  error: PostgrestError | null;
}> {
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("users")
    .select("id, display_name, email")
    .eq("is_deleted", false)
    .eq("status", USER_STATUS.PENDING);

  if (error) {
    console.error("Supabase 承認待ちユーザー一覧取得エラー:", error.message);
    return { data: null, error };
  }

  return { data, error: null };
}

/**
 * usersテーブルから指定のauth_idのユーザーの完全な情報を取得する（サーバーサイド用）
 * @param param0 - パラメータオブジェクト
 * @param {string} param0.authId - ユーザーの認証ID（必須）
 * @returns { data: UserType | null, error: PostgrestError | null } - ユーザー情報とエラー
 */
export async function fetchUserByAuthIdInServer({
  authId,
}: {
  authId: string;
}): Promise<{ data: UserType | null; error: PostgrestError | null }> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("auth_id", authId)
    .eq("is_deleted", false)
    .maybeSingle();

  if (error || !data) {
    console.error("Supabase ユーザー情報取得エラー:", error?.message);
    return { data: null, error };
  }

  return { data, error: null };
}

/**
 * usersテーブルのユーザープロフィールを更新する（サーバーサイド用）
 * @param param0 - パラメータオブジェクト
 * @param {number} param0.id - ユーザーID
 * @param {string} param0.displayName - 表示名
 * @param {string} param0.bio - 自己紹介
 * @returns { data: UserType | null, error: PostgrestError | null } - 更新結果とエラー
 */
export async function updateUserProfileServerInServer({
  id,
  displayName,
  bio,
  x_url,
  facebook_url,
  instagram_url,
  github_url,
  portfolio_url,
}: {
  id: number;
  displayName: string;
  bio: string;
  x_url: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
}): Promise<PostgrestError | null> {
  const supabase = await createServerSupabaseClient();

  const { error } = await supabase
    .from("users")
    .update({
      display_name: displayName,
      bio,
      x_url,
      facebook_url,
      instagram_url,
      github_url,
      portfolio_url,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select()
    .single();

  if (error) {
    console.error("Supabase プロフィール更新エラー:", error.message);
    return error;
  }

  return null;
}

/**
 * アクティブな positions 一覧を取得する
 * @returns { data: PositionType[] | null, error: PostgrestError | null }
 */
export async function fetchActivePositions(): Promise<{
  data: PositionType[] | null;
  error: PostgrestError | null;
}> {
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("positions")
    .select("*")
    .eq("is_deleted", false)
    .order("display_order", { ascending: true });

  if (error) {
    console.error("Supabase positions取得エラー:", error.message);
    return { data: null, error };
  }

  return { data, error: null };
}

/**
 * ユーザーの position_tag IDs を取得する
 * @param userId - ユーザーID
 * @returns { data: number[] | null, error: PostgrestError | null }
 */
export async function fetchUserPositionTagsByUserId(userId: number): Promise<{
  data: number[] | null;
  error: PostgrestError | null;
}> {
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("position_tags")
    .select("position_id")
    .eq("user_id", userId);

  if (error) {
    console.error("Supabase position_tags取得エラー:", error.message);
    return { data: null, error };
  }

  return { data: data.map(tag => tag.position_id), error: null };
}

/**
 * ユーザーに紐づく「削除済み（is_deleted = true）」の positions の ID を取得する
 * 一覧・編集画面では削除済み役職を表示しないため、保存時に温存する目的で利用する
 * @param userId - ユーザーID
 * @returns { data: number[] | null, error: PostgrestError | null }
 */
export async function fetchDeletedPositionIdsByUserId(userId: number): Promise<{
  data: number[] | null;
  error: PostgrestError | null;
}> {
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("position_tags")
    .select("position_id, positions!inner(is_deleted)")
    .eq("user_id", userId)
    .eq("positions.is_deleted", true);

  if (error) {
    console.error("Supabase 削除済み position_tags取得エラー:", error.message);
    return { data: null, error };
  }

  return { data: data.map(tag => tag.position_id), error: null };
}

/**
 * ユーザーの position_tags を更新する（既存削除 → 新規挿入）
 * @param userId - ユーザーID
 * @param positionIds - 設定する position ID の配列
 * @returns PostgrestError | null
 */
export async function updateUserPositionTagsInServer(
  userId: number,
  positionIds: number[]
): Promise<AuthError | PostgrestError | null> {
  const supabase = await createServerSupabaseClient();

  const { authId, error: authError } = await getServerCurrentUser();
  if (authError) {
    return authError;
  }
  if (!authId) {
    return new PostgrestError({
      code: "PGRST116",
      details: "",
      hint: "",
      message: "ユーザーが見つかりません",
    });
  }

  const { data: currentUser, error: currentUserError } = await supabase
    .from("users")
    .select("role")
    .eq("auth_id", authId)
    .single();

  if (currentUserError) {
    console.error("Supabase 認証ユーザーロール取得エラー:", currentUserError.message);
    return currentUserError;
  }

  if (!checkContentPermissions(currentUser.role)) {
    return new PostgrestError({
      code: "42501",
      details: "",
      hint: "",
      message: "役職の変更はadmin・maintainer権限が必要です",
    });
  }

  const { error: deleteError } = await supabase
    .from("position_tags")
    .delete()
    .eq("user_id", userId);

  if (deleteError) {
    console.error("Supabase position_tags削除エラー:", deleteError.message);
    return deleteError;
  }

  const uniquePositionIds = [...new Set(positionIds)];

  if (uniquePositionIds.length === 0) {
    return null;
  }

  const { error: insertError } = await supabase.from("position_tags").insert(
    uniquePositionIds.map(positionId => ({
      user_id: userId,
      position_id: positionId,
    }))
  );

  if (insertError) {
    console.error("Supabase position_tags挿入エラー:", insertError.message);
    return insertError;
  }

  return null;
}

export type ClaimRegistrationSlackResult = {
  claimed: boolean;
  alreadyNotified: boolean;
  displayName: string;
  error: PostgrestError | null;
};

type RegistrationNotificationRow = {
  display_name: string;
  registration_notified_at: string | null;
};

type UsersNotificationQuery = {
  select: (columns: string) => UsersNotificationQuery;
  update: (values: { registration_notified_at: string | null }) => UsersNotificationQuery;
  eq: (column: string, value: string | boolean) => UsersNotificationQuery;
  is: (column: string, value: null) => UsersNotificationQuery;
  maybeSingle: () => Promise<{
    data: RegistrationNotificationRow | null;
    error: PostgrestError | null;
  }>;
};

/**
 * 新規登録 Slack 通知を1回に制限する。
 * `registration_notified_at` が NULL の行だけを原子的に更新して通知権を取得する。
 * カラム追加: supabase/migrations/01_tables/users/07_add_registration_notified_at_to_users.sql
 */
export async function claimRegistrationSlackNotification({
  authId,
}: {
  authId: string;
}): Promise<ClaimRegistrationSlackResult> {
  const supabase = await createServerSupabaseClient();
  const users = supabase.from("users") as unknown as UsersNotificationQuery;
  const { data, error } = await users
    .select("display_name, registration_notified_at")
    .eq("auth_id", authId)
    .eq("status", USER_STATUS.PENDING)
    .eq("is_deleted", false)
    .maybeSingle();

  if (error) {
    console.error("Slack通知の通知権確認エラー:", error.message);
    return { claimed: false, alreadyNotified: false, displayName: "", error };
  }
  if (!data) {
    return { claimed: false, alreadyNotified: false, displayName: "", error: null };
  }

  if (data.registration_notified_at) {
    return {
      claimed: false,
      alreadyNotified: true,
      displayName: data.display_name,
      error: null,
    };
  }

  const { data: claimed, error: updateError } = await (
    supabase.from("users") as unknown as UsersNotificationQuery
  )
    .update({ registration_notified_at: new Date().toISOString() })
    .eq("auth_id", authId)
    .eq("status", USER_STATUS.PENDING)
    .is("registration_notified_at", null)
    .select("display_name, registration_notified_at")
    .maybeSingle();

  if (updateError) {
    console.error("Slack通知の通知権取得エラー:", updateError.message);
    return {
      claimed: false,
      alreadyNotified: false,
      displayName: data.display_name,
      error: updateError,
    };
  }
  if (!claimed) {
    return {
      claimed: false,
      alreadyNotified: true,
      displayName: data.display_name,
      error: null,
    };
  }

  return {
    claimed: true,
    alreadyNotified: false,
    displayName: claimed.display_name,
    error: null,
  };
}

/**
 * Slack 通知の送信に失敗したとき、通知権を戻す。
 */
export async function releaseRegistrationSlackNotification({
  authId,
}: {
  authId: string;
}): Promise<void> {
  const supabase = await createServerSupabaseClient();
  const users = supabase.from("users") as unknown as UsersNotificationQuery;
  const { error } = await users
    .update({ registration_notified_at: null })
    .eq("auth_id", authId)
    .eq("status", USER_STATUS.PENDING)
    .maybeSingle();

  if (error) {
    console.error("Slack通知の通知権ロールバックエラー:", error.message);
  }
}
