"use client";

import { Button, Menu } from "@mantine/core";
import { EllipsisVertical } from "lucide-react";

interface MemberPositionMenuProps {
  memberName: string;
  onEdit: () => void;
}

/**
 * 会員カードの管理メニュー（⋮）
 * 表示可否は呼び出し元（MemberCard）で判定する
 */
export function MemberPositionMenu({ memberName, onEdit }: MemberPositionMenuProps) {
  return (
    <Menu>
      <Menu.Target>
        <Button
          aria-label={`${memberName}の管理メニュー`}
          variant="subtle"
          size="compact-xs"
          p="4px"
          style={{
            backgroundColor: "white",
            color: "black",
            borderRadius: "4px",
          }}
        >
          <EllipsisVertical size={16} />
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item onClick={onEdit}>役職を編集</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
