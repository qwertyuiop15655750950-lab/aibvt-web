// 只声明本项目用到的 ali-oss 接口，避免为类型检查再引入 @types 依赖。
declare module "ali-oss" {
  interface ClientOptions {
    region: string;
    accessKeyId: string;
    accessKeySecret: string;
    bucket?: string;
    secure?: boolean;
    authorizationV4?: boolean;
  }
  interface PutOptions {
    mime?: string;
    headers?: Record<string, string>;
  }
  interface GetResult {
    content: Buffer;
    res?: { status: number };
  }
  export default class OSS {
    constructor(options: ClientOptions);
    put(
      name: string,
      file: Buffer | string,
      options?: PutOptions,
    ): Promise<{ name: string; url?: string }>;
    get(name: string): Promise<GetResult>;
    delete(name: string): Promise<unknown>;
    signatureUrlV4(
      method: string,
      expires: number,
      request: Record<string, unknown>,
      objectName: string,
    ): Promise<string>;
    useBucket(bucket: string): void;
  }
}
