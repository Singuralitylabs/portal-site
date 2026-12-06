"use client";

import { useState } from "react";
import { Button, Group, Modal, MultiSelect, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import type { PositionType } from "@/app/types";
import { updateMemberPositionTags } from "../actions";
import { toPositionSelectOptions } from "../utils";

interface MemberPositionEditModalProps {
  onClose: () => void;
  userId: number;
  displayName: string;
  positions: PositionType[];
  initialPositionIds: number[];
}

/**
 * 会員の役職を編集するモーダル
 * 開くたびに親で mount し直すことで、初期値（現在の役職）を毎回読み込む
 */
export function MemberPositionEditModal({
  onClose,
  userId,
  displayName,
  positions,
  initialPositionIds,
}: MemberPositionEditModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialPositionIds.map(String));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const options = toPositionSelectOptions(positions);

  const handleSave = async () => {
    setSubmitting(true);
    setErrorMessage(null);

    const result = await updateMemberPositionTags(userId, selectedIds.map(Number));

    setSubmitting(false);
    if (!result.success) {
      setErrorMessage(result.message ?? "役職の更新に失敗しました");
      return;
    }

    notifications.show({ color: "green", message: `${displayName} の役職を更新しました` });
    onClose();
  };

  return (
    <Modal opened onClose={onClose} title="役職を編集" centered size="md">
      <Stack gap="md">
        <Text size="sm" fw={500}>
          {displayName}
        </Text>
        <MultiSelect
          label="役職（複数選択可能）"
          description="選択を外して保存すると、その役職は削除されます"
          data={options}
          value={selectedIds}
          onChange={setSelectedIds}
          placeholder={selectedIds.length > 0 ? undefined : "役職を選択"}
          searchable
          clearable
          disabled={submitting}
        />
        {errorMessage && (
          <Text c="red" size="sm">
            {errorMessage}
          </Text>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose} disabled={submitting}>
            キャンセル
          </Button>
          <Button onClick={handleSave} loading={submitting}>
            保存
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
