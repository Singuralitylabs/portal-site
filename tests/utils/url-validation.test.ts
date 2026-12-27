import { isValidUrl } from "@/app/utils/url-validation";

// 前後の半角空白は new URL が除去するため、isValidUrl 側での trim は不要（#349 項目7）
describe("isValidUrl", () => {
  it("空・nullは許容する", () => {
    expect(isValidUrl(null)).toBe(true);
    expect(isValidUrl("  ")).toBe(true);
  });

  it("前後の半角スペース・タブ・改行を許容する", () => {
    expect(isValidUrl("  https://a.example  ")).toBe(true);
    expect(isValidUrl("\thttps://a.example\n")).toBe(true);
  });

  it("先頭が全角スペースのURLは拒否する", () => {
    expect(isValidUrl("　https://a.example")).toBe(false);
  });

  it("ホスト直後が全角スペースのURLは拒否する", () => {
    expect(isValidUrl("https://a.example　")).toBe(false);
  });

  it("httpなど https 以外は拒否する", () => {
    expect(isValidUrl("http://a.example")).toBe(false);
    expect(isValidUrl("javascript:alert(1)")).toBe(false);
  });
});
