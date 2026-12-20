"use server";

import { revalidatePath } from "next/cache";
import {
  fetchActivePositions,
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

  // 実在する有効な役職IDかを、書き込み前に確認する
  // 削除→挿入の途中で挿入だけ失敗すると会員の役職がすべて消えるため、不正なIDは何も変更せずに拒否する
  const { data: activePositions, error: positionsError } = await fetchActivePositions();
  if (positionsError || !activePositions) {
    return { success: false, message: "役職一覧の取得に失敗しました" };
  }
  const activePositionIdSet = new Set(activePositions.map(position => position.id));
  if (!positionIds.every(id => activePositionIdSet.has(id))) {
    return { success: false, message: "存在しない役職が含まれています" };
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
