import { getViewAs } from "@/lib/session";
import { ViewAsBar } from "./view-as-bar";

export async function ViewAsMount() {
  const v = await getViewAs().catch(() => null);
  return v ? <ViewAsBar name={v.viewed.name} /> : null;
}
