import { ethers, upgrades } from "hardhat";

async function main() {
  const PROXY_ADDRESS = process.env.VOTING_RECORD_PROXY_ADDRESS;

  if (!PROXY_ADDRESS) {
    throw new Error("VOTING_RECORD_PROXY_ADDRESS not set in environment variables");
  }

  const [deployer] = await ethers.getSigners();

  console.log("Upgrading VotingRecord contract with account:", deployer.address);
  console.log("Proxy address:", PROXY_ADDRESS);

  const VotingRecordV2Factory = await ethers.getContractFactory("VotingRecord");

  console.log("Preparing upgrade...");

  const upgraded = await upgrades.upgradeProxy(PROXY_ADDRESS, VotingRecordV2Factory);

  await upgraded.waitForDeployment();

  const newImplementationAddress = await upgrades.erc1967.getImplementationAddress(PROXY_ADDRESS);

  console.log("VotingRecord upgraded successfully!");
  console.log("Proxy address (unchanged):", PROXY_ADDRESS);
  console.log("New implementation address:", newImplementationAddress);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });