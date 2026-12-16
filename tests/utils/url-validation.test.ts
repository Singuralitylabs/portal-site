import { isValidUrl } from "@/app/utils/url-validation";

describe("isValidUrl", () => {
  it("空・nullは許容する", () => {
    expect(isValidUrl(null)).toBe(true);
    expect(isValidUrl("  ")).toBe(true);
  });

  it("前後の半角スペース・改行を許容する", () => {
    expect(isValidUrl("  https://a.example  ")).toBe(true);
    expect(isValidUrl("\thttps://a.example\n")).toBe(true);
  });

  it("全角スペース付きURLは拒否する（未トリムで保存されリンクが壊れるため）", () => {
    expect(isValidUrl("　https://a.example　")).toBe(false);
  });

  it("httpなど https 以外は拒否する", () => {
    expect(isValidUrl("http://a.example")).toBe(false);
    expect(isValidUrl("javascript:alert(1)")).toBe(false);
  });
});
