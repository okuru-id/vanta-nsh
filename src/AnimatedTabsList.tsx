import type { JSX } from "nsh";
import { TabsList, type TabsListProps } from "./ui";

export type AnimatedTabsListProps = TabsListProps;

/** Use inside Tabs. TabsList moves the native indicator to the selected tab. */
export function AnimatedTabsList(props: AnimatedTabsListProps): JSX.Element {
  return <TabsList {...props} />;
}
