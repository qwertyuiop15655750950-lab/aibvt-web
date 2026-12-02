import { CONTRACT_STATUS_LABEL, CONTRACT_TITLE } from "@/lib/creator-contract-template";
import type { contractView } from "@/lib/creator-contracts";

export function ContractIdentity({ contract }: { contract: ReturnType<typeof contractView> }) {
  return (
    <p className="my-3 text-sm text-neutral-600">
      {CONTRACT_STATUS_LABEL[contract.status]} · 版本 {contract.templateVersion}
      <br />
      签署人：{contract.realName} · 证件号：{contract.maskedIdCard}
    </p>
  );
}

export function ContractEvidence({ contract }: { contract: ReturnType<typeof contractView> }) {
  return (
    <>
      <p className="my-4 whitespace-pre-wrap break-words text-sm leading-7">
        {contract.contentSnapshot}
      </p>
      {contract.signedAt && (
        <p className="text-sm">
          签署时间：{contract.signedAt.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })}
          （北京时间）
        </p>
      )}
      {contract.fileHash && (
        <p className="break-all text-sm">
          签名 SHA-256：<code>{contract.fileHash}</code>
        </p>
      )}
      {contract.signatureUrl && (
        <a
          className="my-3 block w-fit rounded border bg-white p-2"
          href={contract.signatureUrl}
          target="_blank"
          rel="noreferrer"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="max-h-48 max-w-full"
            src={contract.signatureUrl}
            alt={`${CONTRACT_TITLE}手写签名原图`}
          />
        </a>
      )}
    </>
  );
}
