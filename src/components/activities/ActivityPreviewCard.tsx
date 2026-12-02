import type { ReactElement } from "react";
import type { CategoryValue } from "@/lib/constants/categories";

export type ActivityPreviewCardProps = {
  category: CategoryValue;
  title: string;
  startTime: Date | null;
  location: string;
  capacity: number;
};

export function ActivityPreviewCard(props: ActivityPreviewCardProps): ReactElement {
  void props;
  throw new Error("not implemented");
}
