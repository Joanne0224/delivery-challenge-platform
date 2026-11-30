import { getCurrentMember } from "@/lib/session";
import { loadMyAnnouncements } from "@/lib/announcements";
import { formatDate, taipeiToday } from "@/lib/uber-time";
import { AnnouncementCenter } from "./announcement-center";
import { AutoRefresh } from "./auto-refresh";
import { TapMarks } from "./tap-marks";

// 登入後每一頁都有右側的「📢 公告」標籤（沒登入的登入頁不顯示）；示範帳號另外有錄影模式的紅色點擊圈
export async function AnnouncementsMount() {
  const me = await getCurrentMember().catch(() => null);
  if (!me) return null;
  const list = await loadMyAnnouncements(me).catch(() => []);
  return (
    <>
    <AutoRefresh />
    {me.is_test && <TapMarks />}
    <AnnouncementCenter
      items={list.map((a) => ({
        id: a.id,
        slug: a.slug,
        title: a.title,
        body: a.body,
        linkUrl: a.linkUrl,
        linkLabel: a.linkLabel,
        pinned: a.pinned,
        important: a.important,
        date: formatDate(taipeiToday(new Date(a.publishAt))),
        publishedAt: a.publishAt,
        images: a.images.flatMap((i) => (i.url ? [i.url] : [])),
        read: a.read,
        tag: a.tag,
      }))}
    />
    </>
  );
}
