import { expect } from "chai";
import { ethers, upgrades } from "hardhat";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { MukuChallengeResult } from "../typechain-types";
import { StandardMerkleTree } from "@openzeppelin/merkle-tree";

describe("MukuChallengeResult", function () {
  let mukuChallengeResult: MukuChallengeResult;
  let owner: HardhatEthersSigner;
  let addr1: HardhatEthersSigner;
  let addr2: HardhatEthersSigner;

  const CHALLENGE_ID = 1;
  const CHALLENGE_TITLE = "Test Challenge Song";
  const COMPOSER_ID = 101;  // Muku service composer ID
  const WINNER_SINGER_ID = 201; // Winner singer ID

  beforeEach(async function () {
    [owner, addr1, addr2] = await ethers.getSigners();

    const MukuChallengeResultFactory = await ethers.getContractFactory("MukuChallengeResult");
    mukuChallengeResult = await upgrades.deployProxy(
      MukuChallengeResultFactory,
      [owner.address],
      { initializer: "initialize", kind: "uups" }
    ) as unknown as MukuChallengeResult;
    await mukuChallengeResult.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should set the right owner", async function () {
      expect(await mukuChallengeResult.owner()).to.equal(owner.address);
    });

    it("Should initialize with zero challenges", async function () {
      expect(await mukuChallengeResult.challengeCount()).to.equal(0);
    });
  });

  describe("Challenge Result Recording", function () {
    const testRoot = ethers.keccak256(ethers.toUtf8Bytes("test root"));

    it("Should record challenge result in single transaction", async function () {
      await expect(mukuChallengeResult.recordChallengeResult(
        CHALLENGE_ID,
        CHALLENGE_TITLE,
        COMPOSER_ID,
        WINNER_SINGER_ID,
        testRoot
      ))
        .to.emit(mukuChallengeResult, "ChallengeCreated")
        .withArgs(CHALLENGE_ID, CHALLENGE_TITLE, COMPOSER_ID)
        .and.to.emit(mukuChallengeResult, "ResultRecorded")
        .withArgs(CHALLENGE_ID, WINNER_SINGER_ID, testRoot);

      const challenge = await mukuChallengeResult.getChallenge(CHALLENGE_ID);
      expect(challenge[0]).to.equal(CHALLENGE_TITLE);      // title
      expect(challenge[1]).to.equal(COMPOSER_ID);          // composerId
      expect(challenge[2]).to.equal(WINNER_SINGER_ID);     // winnerSingerId
      expect(challenge[3]).to.equal(testRoot);             // merkleRoot
      expect(challenge[4]).to.equal(false);                // isFinalized
      expect(await mukuChallengeResult.challengeCount()).to.equal(1);
    });

    it("Should reject duplicate challenge IDs", async function () {
      await mukuChallengeResult.recordChallengeResult(
        CHALLENGE_ID,
        CHALLENGE_TITLE,
        COMPOSER_ID,
        WINNER_SINGER_ID,
        testRoot
      );
      await expect(
        mukuChallengeResult.recordChallengeResult(
          CHALLENGE_ID,
          "Another Challenge",
          102,
          202,
          testRoot
        )
      ).to.be.revertedWith("Challenge already exists");
    });

    it("Should reject invalid composer ID", async function () {
      await expect(
        mukuChallengeResult.recordChallengeResult(
          CHALLENGE_ID,
          CHALLENGE_TITLE,
          0,
          WINNER_SINGER_ID,
          testRoot
        )
      ).to.be.revertedWith("Invalid composer ID");
    });

    it("Should reject invalid winner ID", async function () {
      await expect(
        mukuChallengeResult.recordChallengeResult(
          CHALLENGE_ID,
          CHALLENGE_TITLE,
          COMPOSER_ID,
          0,
          testRoot
        )
      ).to.be.revertedWith("Invalid winner ID");
    });

    it("Should reject invalid merkle root", async function () {
      await expect(
        mukuChallengeResult.recordChallengeResult(
          CHALLENGE_ID,
          CHALLENGE_TITLE,
          COMPOSER_ID,
          WINNER_SINGER_ID,
          ethers.ZeroHash
        )
      ).to.be.revertedWith("Invalid merkle root");
    });

    it("Should only allow owner to record results", async function () {
      await expect(
        mukuChallengeResult.connect(addr1).recordChallengeResult(
          CHALLENGE_ID,
          CHALLENGE_TITLE,
          COMPOSER_ID,
          WINNER_SINGER_ID,
          testRoot
        )
      ).to.be.reverted;
    });
  });

  describe("Result Updating", function () {
    const testRoot = ethers.keccak256(ethers.toUtf8Bytes("test root"));
    const newRoot = ethers.keccak256(ethers.toUtf8Bytes("new root"));

    beforeEach(async function () {
      await mukuChallengeResult.recordChallengeResult(
        CHALLENGE_ID,
        CHALLENGE_TITLE,
        COMPOSER_ID,
        WINNER_SINGER_ID,
        testRoot
      );
    });

    it("Should update challenge result", async function () {
      await expect(mukuChallengeResult.updateChallengeResult(CHALLENGE_ID, 202, newRoot))
        .to.emit(mukuChallengeResult, "ResultRecorded")
        .withArgs(CHALLENGE_ID, 202, newRoot);

      const challenge = await mukuChallengeResult.getChallenge(CHALLENGE_ID);
      expect(challenge[2]).to.equal(202);      // winnerSingerId
      expect(challenge[3]).to.equal(newRoot);  // merkleRoot
    });

    it("Should reject updating finalized challenge", async function () {
      await mukuChallengeResult.finalizeChallenge(CHALLENGE_ID);

      await expect(
        mukuChallengeResult.updateChallengeResult(CHALLENGE_ID, 202, newRoot)
      ).to.be.revertedWith("Challenge already finalized");
    });

    it("Should reject invalid winner ID", async function () {
      await expect(
        mukuChallengeResult.updateChallengeResult(CHALLENGE_ID, 0, testRoot)
      ).to.be.revertedWith("Invalid winner ID");
    });

    it("Should reject invalid merkle root", async function () {
      await expect(
        mukuChallengeResult.updateChallengeResult(CHALLENGE_ID, WINNER_SINGER_ID, ethers.ZeroHash)
      ).to.be.revertedWith("Invalid merkle root");
    });

    it("Should reject update for non-existent challenge", async function () {
      await expect(
        mukuChallengeResult.updateChallengeResult(999, WINNER_SINGER_ID, testRoot)
      ).to.be.revertedWith("Challenge does not exist");
    });

    it("Should only allow owner to update results", async function () {
      await expect(
        mukuChallengeResult.connect(addr1).updateChallengeResult(CHALLENGE_ID, 202, newRoot)
      ).to.be.reverted;
    });
  });

  describe("Challenge Finalization", function () {
    const testRoot = ethers.keccak256(ethers.toUtf8Bytes("test root"));

    beforeEach(async function () {
      await mukuChallengeResult.recordChallengeResult(
        CHALLENGE_ID,
        CHALLENGE_TITLE,
        COMPOSER_ID,
        WINNER_SINGER_ID,
        testRoot
      );
    });

    it("Should finalize challenge", async function () {
      await expect(mukuChallengeResult.finalizeChallenge(CHALLENGE_ID))
        .to.emit(mukuChallengeResult, "ChallengeFinalized")
        .withArgs(CHALLENGE_ID);

      expect(await mukuChallengeResult.isChallengeFinalized(CHALLENGE_ID)).to.be.true;
    });

    it("Should reject double finalization", async function () {
      await mukuChallengeResult.finalizeChallenge(CHALLENGE_ID);

      await expect(
        mukuChallengeResult.finalizeChallenge(CHALLENGE_ID)
      ).to.be.revertedWith("Already finalized");
    });

    it("Should only allow owner to finalize", async function () {
      await expect(
        mukuChallengeResult.connect(addr1).finalizeChallenge(CHALLENGE_ID)
      ).to.be.reverted;
    });
  });

  describe("Winner Queries", function () {
    const testRoot = ethers.keccak256(ethers.toUtf8Bytes("test root"));

    beforeEach(async function () {
      await mukuChallengeResult.recordChallengeResult(
        CHALLENGE_ID,
        CHALLENGE_TITLE,
        COMPOSER_ID,
        WINNER_SINGER_ID,
        testRoot
      );
    });

    it("Should get challenge winner", async function () {
      expect(await mukuChallengeResult.getChallengeWinner(CHALLENGE_ID)).to.equal(WINNER_SINGER_ID);
    });

    it("Should check finalization status", async function () {
      expect(await mukuChallengeResult.isChallengeFinalized(CHALLENGE_ID)).to.be.false;

      await mukuChallengeResult.finalizeChallenge(CHALLENGE_ID);

      expect(await mukuChallengeResult.isChallengeFinalized(CHALLENGE_ID)).to.be.true;
    });
  });

  describe("Merkle Proof Verification", function () {
    let merkleTree: any;
    let root: string;
    // Voting results: singer ID -> vote count
    const votingResults = [
      { singerId: 201, voteCount: 1000 },
      { singerId: 202, voteCount: 800 },
      { singerId: 203, voteCount: 600 },
    ];

    beforeEach(async function () {
      // Create merkle tree with voting results
      const leaves = votingResults.map(v => [v.singerId, v.voteCount]);
      merkleTree = StandardMerkleTree.of(leaves, ["uint256", "uint256"]);
      root = merkleTree.root;

      await mukuChallengeResult.recordChallengeResult(
        CHALLENGE_ID,
        CHALLENGE_TITLE,
        COMPOSER_ID,
        201,  // 201 wins with most votes
        root
      );
    });

    it("Should verify valid voting proof", async function () {
      for (const [i, v] of merkleTree.entries()) {
        const proof = merkleTree.getProof(i);
        const leaf = merkleTree.leafHash(v);

        const isValid = await mukuChallengeResult.verifyVotingProof(CHALLENGE_ID, proof, leaf);
        expect(isValid).to.be.true;
      }
    });

    it("Should reject invalid proof", async function () {
      const invalidProof = [ethers.keccak256(ethers.toUtf8Bytes("invalid"))];
      const invalidLeaf = ethers.keccak256(ethers.toUtf8Bytes("invalid leaf"));

      const isValid = await mukuChallengeResult.verifyVotingProof(CHALLENGE_ID, invalidProof, invalidLeaf);
      expect(isValid).to.be.false;
    });

    it("Should reject verification for non-existent challenge", async function () {
      await expect(
        mukuChallengeResult.verifyVotingProof(999, [], ethers.ZeroHash)
      ).to.be.revertedWith("Merkle root not set");
    });
  });

  describe("Composer Queries", function () {
    const testRoot = ethers.keccak256(ethers.toUtf8Bytes("test root"));

    it("Should get challenges by composer", async function () {
      // Create multiple challenges with specific IDs
      await mukuChallengeResult.recordChallengeResult(1, "Challenge 1", COMPOSER_ID, 201, testRoot);
      await mukuChallengeResult.recordChallengeResult(2, "Challenge 2", 102, 202, testRoot);
      await mukuChallengeResult.recordChallengeResult(3, "Challenge 3", COMPOSER_ID, 203, testRoot);
      await mukuChallengeResult.recordChallengeResult(4, "Challenge 4", 103, 204, testRoot);

      const composerChallenges = await mukuChallengeResult.getChallengesByComposer(COMPOSER_ID);
      expect(composerChallenges).to.deep.equal([1, 3]);
    });

    it("Should return empty array for composer with no challenges", async function () {
      const composerChallenges = await mukuChallengeResult.getChallengesByComposer(999);
      expect(composerChallenges).to.deep.equal([]);
    });
  });

  describe("Multiple Challenges", function () {
    it("Should manage multiple challenges independently", async function () {
      const challenge1Id = 1;
      const challenge2Id = 2;
      const root1 = ethers.keccak256(ethers.toUtf8Bytes("root1"));
      const root2 = ethers.keccak256(ethers.toUtf8Bytes("root2"));

      // Record challenges with specific IDs
      await mukuChallengeResult.recordChallengeResult(challenge1Id, "Challenge 1", 101, 201, root1);
      await mukuChallengeResult.recordChallengeResult(challenge2Id, "Challenge 2", 102, 202, root2);

      // Verify independence
      const challenge1 = await mukuChallengeResult.getChallenge(challenge1Id);
      const challenge2 = await mukuChallengeResult.getChallenge(challenge2Id);

      expect(challenge1[2]).to.equal(201);   // winnerSingerId
      expect(challenge2[2]).to.equal(202);   // winnerSingerId
      expect(challenge1[3]).to.equal(root1); // merkleRoot
      expect(challenge2[3]).to.equal(root2); // merkleRoot
      expect(await mukuChallengeResult.challengeCount()).to.equal(2);
    });
  });

  describe("Upgradeability", function () {
    it("Should be upgradeable by owner", async function () {
      const MukuChallengeResultV2Factory = await ethers.getContractFactory("MukuChallengeResult");

      await expect(
        upgrades.upgradeProxy(
          await mukuChallengeResult.getAddress(),
          MukuChallengeResultV2Factory
        )
      ).to.not.be.reverted;
    });

    it("Should maintain state after upgrade", async function () {
      const testRoot = ethers.keccak256(ethers.toUtf8Bytes("test"));
      await mukuChallengeResult.recordChallengeResult(
        CHALLENGE_ID,
        CHALLENGE_TITLE,
        COMPOSER_ID,
        WINNER_SINGER_ID,
        testRoot
      );
      await mukuChallengeResult.finalizeChallenge(CHALLENGE_ID);

      const MukuChallengeResultV2Factory = await ethers.getContractFactory("MukuChallengeResult");
      const upgraded = await upgrades.upgradeProxy(
        await mukuChallengeResult.getAddress(),
        MukuChallengeResultV2Factory
      ) as unknown as MukuChallengeResult;

      const challenge = await upgraded.getChallenge(CHALLENGE_ID);
      expect(challenge[0]).to.equal(CHALLENGE_TITLE);      // title
      expect(challenge[1]).to.equal(COMPOSER_ID);          // composerId
      expect(challenge[2]).to.equal(WINNER_SINGER_ID);     // winnerSingerId
      expect(challenge[3]).to.equal(testRoot);             // merkleRoot
      expect(challenge[4]).to.equal(true);                 // isFinalized
      expect(await upgraded.challengeCount()).to.equal(1);
    });
  });
});