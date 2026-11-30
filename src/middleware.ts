import { NextResponse, type NextRequest } from "next/server";

// 從 LINE 裡點連結時，自動改用手機的預設瀏覽器（Safari／Chrome）開啟（2026/11/20 使用者要求）：
// LINE 內建瀏覽器的登入狀態和手機瀏覽器不共用，換來換去就要重新登入。
// LINE 官方支援：網址帶 openExternalBrowser=1 時，LINE 會改用外部瀏覽器開。
// 到了外部瀏覽器後再把這個參數拿掉，網址保持乾淨。
const PARAM = "openExternalBrowser";

export function middleware(req: NextRequest) {
  if (req.method !== "GET") {
    // 看學員時只能看：所有表單動作一律擋下（登入頁除外，避免舊 cookie 卡住登入）
    if (req.cookies.has("dk_view_as") && req.headers.has("next-action") && req.nextUrl.pathname !== "/") {
      return new NextResponse("預覽中只能看，不能改。", { status: 403 });
    }
    return NextResponse.next(); // 送出表單不轉
  }
  const ua = req.headers.get("user-agent") ?? "";
  const inLine = / Line\//i.test(ua);
  const url = req.nextUrl.clone();
  const hasParam = url.searchParams.has(PARAM);

  if (inLine && !hasParam) {
    url.searchParams.set(PARAM, "1");
    return NextResponse.redirect(url);
  }
  if (!inLine && hasParam) {
    url.searchParams.delete(PARAM);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // 只管頁面；程式檔、圖片、圖示不轉
  matcher: ["/((?!_next/|api/|favicon|.*\\.(?:png|jpg|jpeg|svg|ico|webp|txt|xml|json|webmanifest)$).*)"],
};
