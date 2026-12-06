import { updateMemberPositionTags } from "../../../app/(authenticated)/members/actions";
import {
  fetchDeletedPositionIdsByUserId,
  updateUserPositionTagsInServer,
} from "../../../app/services/api/users-server";

jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
}));

jest.mock("../../../app/services/api/users-server", () => ({
  fetchDeletedPositionIdsByUserId: jest.fn(),
  updateUserPositionTagsInServer: jest.fn(),
}));

describe("updateMemberPositionTags", () => {
  const fetchDeletedMock = fetchDeletedPositionIdsByUserId as jest.Mock;
  const updateMock = updateUserPositionTagsInServer as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("削除済み役職の紐づきを温存して、選択された役職と合わせて保存する", async () => {
    fetchDeletedMock.mockResolvedValue({ data: [99], error: null });
    updateMock.mockResolvedValue(null);

    const result = await updateMemberPositionTags(5, [1, 2]);

    expect(result).toEqual({ success: true });
    expect(updateMock).toHaveBeenCalledWith(5, [1, 2, 99]);
  });

  it("選択と削除済み役職が重複しても、重複を除いて保存する", async () => {
    fetchDeletedMock.mockResolvedValue({ data: [2], error: null });
    updateMock.mockResolvedValue(null);

    await updateMemberPositionTags(5, [1, 2, 2]);

    expect(updateMock).toHaveBeenCalledWith(5, [1, 2]);
  });

  it("全て外して保存した場合、削除済み役職だけを残す（役職なし）", async () => {
    fetchDeletedMock.mockResolvedValue({ data: [], error: null });
    updateMock.mockResolvedValue(null);

    const result = await updateMemberPositionTags(5, []);

    expect(result).toEqual({ success: true });
    expect(updateMock).toHaveBeenCalledWith(5, []);
  });

  it("権限不足（42501）の場合は権限メッセージを返す", async () => {
    fetchDeletedMock.mockResolvedValue({ data: [], error: null });
    updateMock.mockResolvedValue({ code: "42501", message: "denied" });

    const result = await updateMemberPositionTags(5, [1]);

    expect(result).toEqual({
      success: false,
      message: "役職の変更は admin・maintainer のみ可能です",
    });
  });

  it("削除済み役職の取得に失敗した場合は保存せず失敗を返す", async () => {
    fetchDeletedMock.mockResolvedValue({ data: null, error: { message: "fail" } });

    const result = await updateMemberPositionTags(5, [1]);

    expect(result.success).toBe(false);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("不正な入力（整数でない ID）は DB に触れずに拒否する", async () => {
    const result = await updateMemberPositionTags(5, [1.5]);

    expect(result.success).toBe(false);
    expect(fetchDeletedMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });
});
