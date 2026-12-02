import type { ReactElement } from "react";

export type ChipProps = {
  label: string;
  color: string;
  selected: boolean;
  onClick: () => void;
};

export function Chip(props: ChipProps): ReactElement {
  void props;
  throw new Error("not implemented");
}
