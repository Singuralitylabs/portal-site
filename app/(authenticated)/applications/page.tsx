import { ErrorMessage } from "@/app/components/ErrorMessage";
import { fetchApplications } from "@/app/services/api/applications-server";
import { fetchCategoriesByType } from "@/app/services/api/categories-server";
import { ApplicationsPageTemplate } from "./components/Template";
import { checkContentPermissions } from "@/app/services/auth/permissions";
import { fetchUserInfoByAuthId, fetchActiveUsers } from "@/app/services/api/users-server";
import { getServerCurrentUser } from "@/app/services/api/supabase-server";
import type { SelectDeveloperType } from "@/app/types";

export default async function ApplicationsPage() {
  // サーバーサイドで利用ユーザー情報を参照
  const { authId, error: currentUserError } = await getServerCurrentUser();
  if (currentUserError) {
    console.error("認証情報の取得に失敗:", currentUserError);
    return <ErrorMessage>認証情報を取得できませんでした。</ErrorMessage>;
  }

  // アプリデータ・カテゴリーデータ・ユーザーデータを並列取得
  const [applicationsResult, categoriesResult, userResult] = await Promise.all([
    fetchApplications(),
    fetchCategoriesByType("applications"),
    fetchUserInfoByAuthId({ authId: authId }),
  ]);

  const { data: applications, error: applicationError } = applicationsResult;
  if (applicationError || !applications) {
    console.error("アプリデータの取得に失敗:", applicationError);
    return <ErrorMessage>アプリデータを取得できませんでした。</ErrorMessage>;
  }

  const { data: categories, error: categoryError } = categoriesResult;
  if (categoryError || !categories) {
    console.error("カテゴリーデータの取得に失敗:", categoryError);
    return <ErrorMessage>カテゴリーデータを取得できませんでした。</ErrorMessage>;
  }

  const { id: userId, role, error: roleError } = userResult;
  if (roleError || !role || !userId) {
    console.error("ユーザー情報の取得に失敗:", roleError);
    return <ErrorMessage>ユーザー情報を取得できませんでした。</ErrorMessage>;
  }

  // コンテンツ管理者のみ開発者データを取得
  const isContentMgr = checkContentPermissions(role);
  let developers: SelectDeveloperType[] = [];
  if (isContentMgr) {
    const { data: developersData, error: developersError } = await fetchActiveUsers();
    if (developersError || !developersData) {
      console.error("開発者データの取得に失敗:", developersError);
      // コンテンツ管理者でも開発者データ取得失敗時は空配列で継続
    } else {
      developers = developersData.map(developer => ({
        id: developer.id,
        display_name: developer.display_name,
      }));
    }
  }

  return (
    <ApplicationsPageTemplate
      applications={applications}
      categories={categories}
      developers={developers}
      isContentMgr={isContentMgr}
      userId={userId}
    />
  );
}
