import { ErrorMessage } from "@/app/components/ErrorMessage";
import { getServerCurrentUser } from "@/app/services/api/supabase-server";
import { fetchUserInfoByAuthId } from "@/app/services/api/users-server";
import { checkContentPermissions } from "@/app/services/auth/permissions";
import { fetchCategoriesForManagement } from "@/app/services/api/categories-server";
import { CategoriesPageTemplate } from "./components/Template";

export default async function CategoriesPage() {
  const { authId, error: currentUserError } = await getServerCurrentUser();
  if (currentUserError) {
    console.error("認証情報の取得に失敗:", currentUserError);
    return <ErrorMessage>認証情報を取得できませんでした。</ErrorMessage>;
  }

  const { role, error: roleError } = await fetchUserInfoByAuthId({ authId });
  if (roleError || !role) {
    console.error("ユーザー情報の取得に失敗:", roleError);
    return <ErrorMessage>ユーザー情報を取得できませんでした。</ErrorMessage>;
  }

  if (!checkContentPermissions(role)) {
    return <ErrorMessage>カテゴリー管理権限がありません。</ErrorMessage>;
  }

  const [documentCategories, videoCategories, applicationCategories] = await Promise.all([
    fetchCategoriesForManagement("documents"),
    fetchCategoriesForManagement("videos"),
    fetchCategoriesForManagement("applications"),
  ]);

  if (documentCategories.error || videoCategories.error || applicationCategories.error) {
    console.error("カテゴリーデータの取得に失敗:", {
      documents: documentCategories.error,
      videos: videoCategories.error,
      applications: applicationCategories.error,
    });

    return <ErrorMessage>カテゴリーデータを取得できませんでした。</ErrorMessage>;
  }

  return (
    <CategoriesPageTemplate
      initialCategories={{
        documents: documentCategories.data ?? [],
        videos: videoCategories.data ?? [],
        applications: applicationCategories.data ?? [],
      }}
    />
  );
}
