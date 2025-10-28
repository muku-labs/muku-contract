import { ethers, upgrades } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();

  console.log("Deploying VotingRecord contract with account:", deployer.address);
  console.log("Account balance:", (await ethers.provider.getBalance(deployer.address)).toString());

  const VotingRecordFactory = await ethers.getContractFactory("VotingRecord");

  console.log("Deploying VotingRecord as upgradeable proxy...");

  const votingRecord = await upgrades.deployProxy(
    VotingRecordFactory,
    [deployer.address],
    {
      initializer: "initialize",
      kind: "uups"
    }
  );

  await votingRecord.waitForDeployment();

  const proxyAddress = await votingRecord.getAddress();
  const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
  const adminAddress = await upgrades.erc1967.getAdminAddress(proxyAddress);

  console.log("VotingRecord deployed successfully!");
  console.log("Proxy deployed to:", proxyAddress);
  console.log("Implementation deployed to:", implementationAddress);
  console.log("ProxyAdmin deployed to:", adminAddress);

  console.log("\n✅ Deployment complete!");
  console.log("\nSave these addresses for future use:");
  console.log("VOTING_RECORD_PROXY_ADDRESS=", proxyAddress);
  console.log("VOTING_RECORD_IMPLEMENTATION_ADDRESS=", implementationAddress);
  console.log("PROXY_ADMIN_ADDRESS=", adminAddress);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });