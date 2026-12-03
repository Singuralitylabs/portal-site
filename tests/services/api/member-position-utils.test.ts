import {
  getActivePositionIds,
  mergeWithDeletedPositionIds,
  toPositionSelectOptions,
} from "../../../app/(authenticated)/members/utils";

describe("getActivePositionIds", () => {
  it("会員の position_tags から役職 ID を抽出し、positions が null の要素は除外する", () => {
    const member = {
      position_tags: [
        { positions: { id: 1, name: "代表", is_deleted: false } },
        { positions: null },
        { positions: { id: 3, name: "開発", is_deleted: false } },
      ],
    };

    expect(getActivePositionIds(member)).toEqual([1, 3]);
  });

  it("position_tags が空の場合は空配列を返す", () => {
    expect(getActivePositionIds({ position_tags: [] })).toEqual([]);
  });
});

describe("mergeWithDeletedPositionIds", () => {
  it("選択された ID と削除済み ID を結合する", () => {
    expect(mergeWithDeletedPositionIds([1, 2], [99])).toEqual([1, 2, 99]);
  });

  it("重複した ID を除去する", () => {
    expect(mergeWithDeletedPositionIds([1, 2, 2], [2])).toEqual([1, 2]);
  });

  it("選択が空でも削除済み ID は残す", () => {
    expect(mergeWithDeletedPositionIds([], [99])).toEqual([99]);
  });
});

describe("toPositionSelectOptions", () => {
  it("役職を value（文字列 ID）と label（役職名）の選択肢に変換する", () => {
    const positions = [
      {
        id: 7,
        name: "広報",
        description: null,
        display_order: 1,
        is_leadership: false,
        is_deleted: false,
        created_at: "",
        updated_at: "",
      },
    ];

    expect(toPositionSelectOptions(positions)).toEqual([{ value: "7", label: "広報" }]);
  });
});
