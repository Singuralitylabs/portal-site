"use client";

import { MemberType, PositionType } from "@/app/types";
import { Card, Avatar, Text, Group, Badge } from "@mantine/core";
import { MemberDetailModal } from "./MemberDetailModal";
import { MemberPositionMenu } from "./MemberPositionMenu";
import { MemberPositionEditModal } from "./MemberPositionEditModal";
import { useState } from "react";
import { getActivePositionIds } from "../utils";

interface MemberCardProps {
  member: MemberType;
  positions: PositionType[];
  canManagePositions: boolean;
}

export function MemberCard({ member, positions, canManagePositions }: MemberCardProps) {
  const [modalOpened, setModalOpened] = useState(false);
  const [positionModalOpened, setPositionModalOpened] = useState(false);

  const avatarSrc = member.profile_image_url ?? member.avatar_url ?? null;
  const avatarContent = member.display_name.charAt(0).toUpperCase();

  // 編集画面の初期値は、一覧に表示されている（有効な）役職のみ
  const activePositionIds = getActivePositionIds(member);

  return (
    <div>
      <Card
        shadow="sm"
        padding="lg"
        radius="md"
        withBorder
        onClick={() => setModalOpened(true)}
        style={{ cursor: "pointer", position: "relative" }}
      >
        {canManagePositions && (
          // 管理メニューのクリックがカード全体の詳細モーダル起動に伝播しないよう止める
          <div
            style={{ position: "absolute", top: 8, right: 8, zIndex: 1 }}
            onClick={e => e.stopPropagation()}
          >
            <MemberPositionMenu
              memberName={member.display_name}
              onEdit={() => setPositionModalOpened(true)}
            />
          </div>
        )}
        <Group align="flex-start" gap="sm">
          <Avatar src={avatarSrc} color="blue" radius="xl">
            {!avatarSrc && avatarContent}
          </Avatar>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Group
              align="flex-start"
              gap="md"
              mb={8}
              style={{
                minHeight: "2.5em",
                marginBottom: 8,
                paddingRight: canManagePositions ? 28 : 0,
              }}
              wrap="nowrap"
            >
              <Text fw={500} size="lg" truncate>
                {member.display_name}
              </Text>
              {member.position_tags && member.position_tags.length > 0 && (
                <Group
                  gap={6}
                  style={{
                    maxWidth: "60%",
                    flexWrap: "wrap",
                    maxHeight: "2.5em",
                    overflow: "hidden",
                  }}
                >
                  {member.position_tags.map(
                    tag =>
                      tag.positions && (
                        <Badge
                          key={tag.positions.id}
                          size="xs"
                          variant="light"
                          color="blue"
                          style={{ fontSize: "0.5rem" }}
                        >
                          {tag.positions.name}
                        </Badge>
                      )
                  )}
                </Group>
              )}
            </Group>
            <Text size="sm" c="dimmed" lineClamp={3} style={{ minHeight: "4.5em" }}>
              {member.bio || ""}
            </Text>
          </div>
        </Group>
      </Card>
      <MemberDetailModal
        opened={modalOpened}
        onClose={() => setModalOpened(false)}
        memberInfo={member}
        profileImageUrl={member.profile_image_url}
      />
      {positionModalOpened && (
        <MemberPositionEditModal
          onClose={() => setPositionModalOpened(false)}
          userId={member.id}
          displayName={member.display_name}
          positions={positions}
          initialPositionIds={activePositionIds}
        />
      )}
    </div>
  );
}
