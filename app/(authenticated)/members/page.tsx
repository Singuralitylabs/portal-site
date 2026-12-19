import { MembersPageTemplate } from "./components/Template";
import {
  fetchActiveUsers,
  fetchActivePositions,
  fetchUserInfoByAuthId,
} from "@/app/services/api/users-server";
import { getServerCurrentUser } from "@/app/services/api/supabase-server";
import { checkContentPermissions } from "@/app/services/auth/permissions";

export default async function MembersPage() {
  const { authId } = await getServerCurrentUser();

  const [{ data, error }, { data: positions }, currentUser] = await Promise.all([
    fetchActiveUsers(),
    fetchActivePositions(),
    // 同一リクエストの layout と共有されるため、追加クエリは発生しない（fetchUserInfoByAuthId は cache 済み）
    authId ? fetchUserInfoByAuthId({ authId }) : Promise.resolve(null),
  ]);

  if (error || !data) {
    console.error("会員一覧の取得に失敗:", error);
    return <p>会員一覧を取得できませんでした。</p>;
  }

  // 役職の編集可否は表示制御のみに使う（実際の権限は RLS と updateUserPositionTagsInServer で担保）
  const canManagePositions = checkContentPermissions(currentUser?.role ?? "");

  return (
    <MembersPageTemplate
      members={data}
      positions={positions ?? []}
      canManagePositions={canManagePositions}
    />
  );
}
