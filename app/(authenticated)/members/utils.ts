import type { MemberType, PositionType } from "@/app/types";

/**
 * 会員カードに表示されている（有効な）役職の ID 一覧を返す
 * fetchActiveUsers で削除済み役職は除外されているため、編集画面の初期値として使える
 */
export function getActivePositionIds(member: Pick<MemberType, "position_tags">): number[] {
  return member.position_tags
    .map(tag => tag.positions?.id)
    .filter((id): id is number => id != null);
}

/**
 * 編集画面で選択された役職 ID と、一覧には表示されない削除済み役職 ID を結合する
 * 重複は除去する。削除済み役職の紐づきを保存時に消さないために使用する
 */
export function mergeWithDeletedPositionIds(
  selectedPositionIds: number[],
  deletedPositionIds: number[]
): number[] {
  return [...new Set([...selectedPositionIds, ...deletedPositionIds])];
}

/**
 * 役職を MultiSelect 用の選択肢に変換する
 */
export function toPositionSelectOptions(
  positions: PositionType[]
): { value: string; label: string }[] {
  return positions.map(position => ({
    value: String(position.id),
    label: position.name,
  }));
}
