import { ErrorMessage } from "@/app/components/ErrorMessage";
import { getServerCurrentUser } from "@/app/services/api/supabase-server";
import { fetchUserInfoByAuthId } from "@/app/services/api/users-server";
import { checkContentPermissions } from "@/app/services/auth/permissions";
import {
  fetchDeletedDocuments,
  fetchDeletedVideos,
  fetchDeletedApplications,
  fetchDeletedCategories,
} from "@/app/services/api/trash-server";
import { TrashPageTemplate } from "./components/Template";

export default async function TrashPage() {
  const { authId, error: currentUserError } = await getServerCurrentUser();
  if (currentUserError) {
    console.error("認証情報の取得に失敗:", currentUserError);
    return <ErrorMessage>認証情報を取得できませんでした。</ErrorMessage>;
  }

  const { id: userId, role, error: roleError } = await fetchUserInfoByAuthId({ authId });
  if (roleError || !role) {
    console.error("ユーザー情報の取得に失敗:", roleError);
    return <ErrorMessage>ユーザー情報を取得できませんでした。</ErrorMessage>;
  }

  if (!checkContentPermissions(role)) {
    return <ErrorMessage>ゴミ箱へのアクセス権限がありません。</ErrorMessage>;
  }

  const [documents, videos, applications, categories] = await Promise.all([
    fetchDeletedDocuments(),
    fetchDeletedVideos(),
    fetchDeletedApplications(),
    fetchDeletedCategories(),
  ]);

  if (documents.error || videos.error || applications.error || categories.error) {
    console.error("削除済みデータの取得に失敗:", {
      documents: documents.error,
      videos: videos.error,
      applications: applications.error,
      categories: categories.error,
    });
    return <ErrorMessage>データの取得に失敗しました。</ErrorMessage>;
  }

  return (
    <TrashPageTemplate
      userId={userId}
      initialData={{
        documents: documents.data ?? [],
        videos: videos.data ?? [],
        applications: applications.data ?? [],
        categories: categories.data ?? [],
      }}
    />
  );
}
