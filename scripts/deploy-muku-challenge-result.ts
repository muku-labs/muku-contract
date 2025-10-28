import { ethers, upgrades } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();

  console.log("Deploying MukuChallengeResult contract with account:", deployer.address);
  console.log("Account balance:", (await ethers.provider.getBalance(deployer.address)).toString());

  const MukuChallengeResultFactory = await ethers.getContractFactory("MukuChallengeResult");

  console.log("Deploying MukuChallengeResult as upgradeable proxy...");

  const mukuChallengeResult = await upgrades.deployProxy(
    MukuChallengeResultFactory,
    [deployer.address],
    {
      initializer: "initialize",
      kind: "uups"
    }
  );

  await mukuChallengeResult.waitForDeployment();

  const proxyAddress = await mukuChallengeResult.getAddress();
  const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
  const adminAddress = await upgrades.erc1967.getAdminAddress(proxyAddress);

  console.log("MukuChallengeResult deployed successfully!");
  console.log("Proxy deployed to:", proxyAddress);
  console.log("Implementation deployed to:", implementationAddress);
  console.log("ProxyAdmin deployed to:", adminAddress);

  console.log("\n✅ Deployment complete!");
  console.log("\nSave these addresses for future use:");
  console.log("MUKU_CHALLENGE_RESULT_PROXY_ADDRESS=", proxyAddress);
  console.log("MUKU_CHALLENGE_RESULT_IMPLEMENTATION_ADDRESS=", implementationAddress);
  console.log("PROXY_ADMIN_ADDRESS=", adminAddress);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });