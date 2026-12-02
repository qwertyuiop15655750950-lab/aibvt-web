// 微信小程序服务端调用层。全部函数接受可注入的 fetcher，便于单测 mock 微信服务器响应。
export type WechatSession = { openid: string; unionid: string | null; sessionKey?: string };
export type WechatPhone = { purePhoneNumber: string };
export type WechatFetcher = (url: string, init?: RequestInit) => Promise<Response>;

const defaultFetcher: WechatFetcher = (url, init) => fetch(url, init);

// 微信 access_token 每日调用次数有上限，进程内缓存到过期前 60 秒。
let inFlightToken: Promise<string> | null = null;
let cachedToken: { value: string; expiresAt: number } | null = null;

function appid(): string {
  return process.env.WECHAT_APPID ?? "";
}
function secret(): string {
  return process.env.WECHAT_SECRET ?? "";
}

/** loginCode 换 openid/unionid（jscode2session）。 */
export async function exchangeLoginCode(
  code: string,
  fetcher: WechatFetcher = defaultFetcher,
): Promise<WechatSession> {
  if (!appid() || !secret()) throw new Error("微信登录未配置");
  const url =
    `https://api.weixin.qq.com/sns/jscode2session?appid=${encodeURIComponent(appid())}` +
    `&secret=${encodeURIComponent(secret())}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
  const res = await fetcher(url);
  const data = (await res.json()) as {
    openid?: string;
    unionid?: string;
    session_key?: string;
    errcode?: number;
    errmsg?: string;
  };
  if (data.errcode || !data.openid) throw new Error(data.errmsg || "微信登录失败");
  return { openid: data.openid, unionid: data.unionid ?? null, sessionKey: data.session_key };
}

/** 获取 access_token（优先读 WECHAT_ACCESS_TOKEN，便于测试/降级）。 */
export async function getWechatAccessToken(
  fetcher: WechatFetcher = defaultFetcher,
): Promise<string> {
  if (process.env.WECHAT_ACCESS_TOKEN) return process.env.WECHAT_ACCESS_TOKEN;
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value;
  if (inFlightToken) return inFlightToken;
  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(appid())}&secret=${encodeURIComponent(secret())}`;
  const pending = (async () => {
    const res = await fetcher(url);
    const data = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
      errcode?: number;
      errmsg?: string;
    };
    if (data.errcode || !data.access_token)
      throw new Error(data.errmsg || "获取 access_token 失败");
    const ttl = Math.max(0, ((data.expires_in ?? 7200) - 60) * 1000);
    cachedToken = { value: data.access_token, expiresAt: Date.now() + ttl };
    return data.access_token;
  })();
  inFlightToken = pending;
  try {
    return await pending;
  } finally {
    inFlightToken = null;
  }
}

/** phoneCode 换用户手机号（getuserphonenumber）。 */
export async function exchangePhoneCode(
  phoneCode: string,
  accessToken: string,
  fetcher: WechatFetcher = defaultFetcher,
): Promise<WechatPhone> {
  const url = `https://api.weixin.qq.com/wxa/business/getuserphonenumber?access_token=${encodeURIComponent(accessToken)}`;
  const res = await fetcher(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: phoneCode }),
  });
  const data = (await res.json()) as {
    phone_info?: { purePhoneNumber?: string };
    errcode?: number;
    errmsg?: string;
  };
  if (data.errcode || !data.phone_info?.purePhoneNumber)
    throw new Error(data.errmsg || "获取手机号失败");
  return { purePhoneNumber: data.phone_info.purePhoneNumber };
}
