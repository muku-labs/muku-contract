import { run } from "hardhat";

async function main() {
  const PROXY_ADDRESS = process.env.VOTING_RECORD_PROXY_ADDRESS;
  const IMPLEMENTATION_ADDRESS = process.env.VOTING_RECORD_IMPLEMENTATION_ADDRESS;

  if (!PROXY_ADDRESS || !IMPLEMENTATION_ADDRESS) {
    throw new Error("Contract addresses not set in environment variables");
  }

  console.log("Verifying contracts on Monad Testnet...");

  try {
    console.log("Verifying implementation contract...");
    await run("verify:verify", {
      address: IMPLEMENTATION_ADDRESS,
      constructorArguments: [],
    });
    console.log("Implementation contract verified!");
  } catch (error: any) {
    if (error.message.includes("Already Verified")) {
      console.log("Implementation contract already verified!");
    } else {
      console.error("Error verifying implementation:", error);
    }
  }

  console.log("\nContract verification complete!");
  console.log("View on Monad Testnet Explorer:");
  console.log(`Proxy: https://testnet.monad.xyz/address/${PROXY_ADDRESS}`);
  console.log(`Implementation: https://testnet.monad.xyz/address/${IMPLEMENTATION_ADDRESS}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });