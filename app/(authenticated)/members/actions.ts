"use server";

import { revalidatePath } from "next/cache";
import {
  fetchDeletedPositionIdsByUserId,
  updateUserPositionTagsInServer,
} from "@/app/services/api/users-server";
import { mergeWithDeletedPositionIds } from "./utils";

export type UpdateMemberPositionTagsResult = {
  success: boolean;
  message?: string;
};

/**
 * 会員一覧から、任意の会員の役職（position_tags）を更新する
 * 権限（admin / maintainer）は updateUserPositionTagsInServer 内で呼び出し元のロールを検証する
 * 一覧・編集画面には表示しない削除済み役職は、保存時に温存する
 * @param userId - 対象会員のユーザーID
 * @param positionIds - 編集画面で選択された有効な役職ID
 * @returns 更新結果（成功可否と表示用メッセージ）
 */
export async function updateMemberPositionTags(
  userId: number,
  positionIds: number[]
): Promise<UpdateMemberPositionTagsResult> {
  if (!Number.isInteger(userId) || !positionIds.every(id => Number.isInteger(id))) {
    return { success: false, message: "入力値が不正です" };
  }

  const { data: deletedPositionIds, error: fetchError } =
    await fetchDeletedPositionIdsByUserId(userId);
  if (fetchError || !deletedPositionIds) {
    return { success: false, message: "現在の役職の取得に失敗しました" };
  }

  const nextPositionIds = mergeWithDeletedPositionIds(positionIds, deletedPositionIds);

  const updateError = await updateUserPositionTagsInServer(userId, nextPositionIds);
  if (updateError) {
    return {
      success: false,
      message:
        updateError.code === "42501"
          ? "役職の変更は admin・maintainer のみ可能です"
          : "役職の更新に失敗しました",
    };
  }

  revalidatePath("/members");
  return { success: true };
}
