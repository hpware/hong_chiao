import {
  createChromeFetch,
  type UpstreamCookies,
} from "@/components/px_items/chromeFetch";
import { endpoint } from "@/components/univeralComponents";

type CaptchaResponse = [string, { ValidateCode?: string; ImgSrc?: string }];

const NETWORK_ERROR_MESSAGES: Record<string, string> = {
  ENOTFOUND: "無法解析校務系統網址 (DNS 查詢失敗)",
  EAI_AGAIN: "DNS 暫時無法解析校務系統網址",
  ECONNREFUSED: "校務系統拒絕連線，主機 IP 可能被封鎖",
  ECONNRESET: "與校務系統的連線被中斷",
  ETIMEDOUT: "連線校務系統逾時",
  EHOSTUNREACH: "無法連到校務系統主機",
  ENETUNREACH: "伺服器網路無法連到校務系統",
  UND_ERR_CONNECT_TIMEOUT: "連線校務系統逾時",
  UND_ERR_SOCKET: "與校務系統的連線發生錯誤",
  CERT_HAS_EXPIRED: "校務系統的 SSL 憑證已過期",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "無法驗證校務系統的 SSL 憑證",
  DEPTH_ZERO_SELF_SIGNED_CERT: "校務系統使用自簽 SSL 憑證",
};

export function describeCaptchaError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (error.name === "TimeoutError" || error.name === "AbortError") {
    return "連線校務系統逾時";
  }

  const cause = error.cause as { code?: string; message?: string } | undefined;
  const code = cause?.code ?? (error as { code?: string }).code;
  if (code && NETWORK_ERROR_MESSAGES[code]) {
    return `${NETWORK_ERROR_MESSAGES[code]} (${code})`;
  }
  if (error.message === "Invalid URL" || code === "ERR_INVALID_URL") {
    return "API_URL 格式錯誤，請確認是否包含 https:// 且沒有多餘的引號或空白";
  }

  const detail = cause?.message ?? code;
  return detail ? `${error.message}: ${detail}` : error.message;
}

function failure(
  error: string,
  extra: Partial<{ remoteStatus: number | ""; url: string; bodyPreview: string }> = {},
) {
  return {
    success: false as const,
    error,
    remoteStatus: extra.remoteStatus ?? ("" as const),
    url: extra.url ?? "",
    bodyPreview: extra.bodyPreview ?? "",
    image: null,
    setCookies: [] as UpstreamCookies,
  };
}

export default async function GetCaptchaImage(
  existingSessionCookie: UpstreamCookies,
) {
  const apiUrl = process.env.API_URL?.trim();
  if (!apiUrl) return failure("API_URL is not set.");

  const client = createChromeFetch(existingSessionCookie, {
    requestTimeoutMs: 15_000,
  });

  try {
    const loginPage = await client.get(
      endpoint(apiUrl, "/B2KPortal/Login.aspx"),
    );
    if (!loginPage.ok) {
      return failure(`校務系統登入頁回應 HTTP ${loginPage.status}`, {
        remoteStatus: loginPage.status,
        url: loginPage.url,
      });
    }

    const captchaResponse = await client.get(
      endpoint(apiUrl, "/B2KPortal/Account/CreateValidateCode"),
      { headers: { "X-Requested-With": "XMLHttpRequest" } },
    );
    const captchaText = await captchaResponse.text();
    const context = {
      remoteStatus: captchaResponse.status,
      url: captchaResponse.url,
      bodyPreview: captchaText.slice(0, 200),
    };

    if (!captchaResponse.ok) {
      return failure(`驗證碼端點回應 HTTP ${captchaResponse.status}`, context);
    }

    let captchaJson: CaptchaResponse;
    try {
      captchaJson = JSON.parse(captchaText) as CaptchaResponse;
    } catch {
      return failure("驗證碼端點沒有回傳 JSON", context);
    }

    const image = Array.isArray(captchaJson) ? captchaJson[1]?.ImgSrc : undefined;
    if (!image) {
      return failure("驗證碼端點的回應中沒有圖片", context);
    }

    return {
      success: true as const,
      error: "",
      ...context,
      image,
      setCookies: client.cookies(),
    };
  } catch (error) {
    return failure(describeCaptchaError(error));
  }
}
