import type { ReactElement } from "react";

export type SeatDotsProps = {
  total: number;
  taken: number;
  /** The viewer holds the first taken seat (shown in the `sun` color). */
  mine?: boolean;
};

export function SeatDots(props: SeatDotsProps): ReactElement {
  void props;
  throw new Error("not implemented");
}
