import { Account, Address, Networks, Operation, TransactionBuilder, nativeToScVal } from "@stellar/stellar-sdk";
import { USDC_SAC, auditTransactionXdrLive } from "./audit-xdr.mjs";
import { HORIZON_URLS } from "./horizon-intel.mjs";

const NETWORK = "stellar:testnet";
const SENDER = "GDQUVW25RTNSHI7XMJQFFQIWZD7NKKUBARUQV375BDCK7VNMAGHWYJ5I";
const RECIPIENT = "GAGIJMTJ2PNUSF3QT36YK5ZQQNBQGLFWX64TVANV5DL66OSBP5JYAZAZ";

export const DEMO_LIMITS = { standard: 0.05, restricted: 0.005 };
const DEMO_TRANSFER_BASE_UNITS = 100_000n;
export const DEMO_TRANSFER_USDC = Number(DEMO_TRANSFER_BASE_UNITS) / 10_000_000;

export async function runSorobanDemo({ maxAmountUsdc, fetchImpl, rpcUrl, horizonUrl }) {
  const horizon = (horizonUrl ?? HORIZON_URLS[NETWORK]).replace(/\/$/, "");
  const response = await fetchImpl(`${horizon}/accounts/${SENDER}`, { signal: AbortSignal.timeout(4500) });
  if (!response.ok) throw new Error("Demo account unavailable");
  const { sequence } = await response.json();
  const contract = USDC_SAC[NETWORK];
  const xdr = new TransactionBuilder(new Account(SENDER, sequence), {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.invokeContractFunction({
      contract,
      function: "transfer",
      args: [
        new Address(SENDER).toScVal(),
        new Address(RECIPIENT).toScVal(),
        nativeToScVal(DEMO_TRANSFER_BASE_UNITS, { type: "i128" }),
      ],
    }))
    .setTimeout(120)
    .build()
    .toXDR();

  const report = await auditTransactionXdrLive({
    xdr,
    targetNetwork: NETWORK,
    requireLiveSimulation: true,
    policy: { expectedPayTo: RECIPIENT, maxAmountUsdc, allowedContracts: [contract] },
  }, { fetchImpl, rpcUrl, horizonUrl: horizon });
  const { status, latestLedger, eventsCount, minResourceFeeXlm } = report.simulation;
  return {
    network: NETWORK,
    checkedAt: new Date().toISOString(),
    xdr,
    recommendation: report.recommendation,
    policy: { maxAmountUsdc },
    simulation: { status, latestLedger, eventsCount, minResourceFeeXlm },
    balanceChanges: report.balanceChanges,
    balanceChangesPartial: report.balanceChangesPartial,
    findings: report.findings,
    policyViolations: report.policyViolations,
  };
}
