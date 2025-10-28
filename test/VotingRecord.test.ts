import {expect} from "chai";
import {ethers, upgrades} from "hardhat";
import {time} from "@nomicfoundation/hardhat-network-helpers";
import {HardhatEthersSigner} from "@nomicfoundation/hardhat-ethers/signers";
import {VotingRecord} from "../typechain-types";

describe("VotingRecord", function () {
  let votingRecord: VotingRecord;
  let owner: HardhatEthersSigner;
  let voter1: HardhatEthersSigner;
  let voter2: HardhatEthersSigner;
  let voter3: HardhatEthersSigner;

  const PROPOSAL_ID = "PROP-001";
  const PROPOSAL_TITLE = "Test Proposal";
  const METADATA = "Test metadata";

  beforeEach(async function () {
    [owner, voter1, voter2, voter3] = await ethers.getSigners();

    const VotingRecordFactory = await ethers.getContractFactory("VotingRecord");
    votingRecord = await upgrades.deployProxy(
      VotingRecordFactory,
      [owner.address],
      { initializer: "initialize" }
    ) as unknown as VotingRecord;
    await votingRecord.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should set the right owner", async function () {
      expect(await votingRecord.owner()).to.equal(owner.address);
    });

    it("Should initialize with zero proposals", async function () {
      expect(await votingRecord.totalProposals()).to.equal(0);
    });
  });

  describe("Proposal Management", function () {
    it("Should create a proposal successfully", async function () {
      const startTime = await time.latest() + 100;
      const endTime = startTime + 3600;

      await expect(
        votingRecord.createProposal(
          PROPOSAL_ID,
          PROPOSAL_TITLE,
          startTime,
          endTime,
          METADATA
        )
      )
        .to.emit(votingRecord, "ProposalCreated")
        .withArgs(1, PROPOSAL_ID, PROPOSAL_TITLE, startTime, endTime);

      expect(await votingRecord.totalProposals()).to.equal(1);

      const result = await votingRecord.getVoteResult(PROPOSAL_ID);
      expect(result.proposalId).to.equal(PROPOSAL_ID);
      expect(result.proposalTitle).to.equal(PROPOSAL_TITLE);
      expect(result.totalVotes).to.equal(0);
      expect(result.finalized).to.equal(false);
    });

    it("Should reject duplicate proposal IDs", async function () {
      const startTime = await time.latest() + 100;
      const endTime = startTime + 3600;

      await votingRecord.createProposal(
        PROPOSAL_ID,
        PROPOSAL_TITLE,
        startTime,
        endTime,
        METADATA
      );

      await expect(
        votingRecord.createProposal(
          PROPOSAL_ID,
          "Another Proposal",
          startTime,
          endTime,
          METADATA
        )
      ).to.be.revertedWith("Proposal ID already exists");
    });

    it("Should reject invalid time ranges", async function () {
      const startTime = await time.latest() + 100;
      const endTime = startTime - 100;

      await expect(
        votingRecord.createProposal(
          PROPOSAL_ID,
          PROPOSAL_TITLE,
          startTime,
          endTime,
          METADATA
        )
      ).to.be.revertedWith("End time must be after start time");
    });

    it("Should only allow owner to create proposals", async function () {
      const startTime = await time.latest() + 100;
      const endTime = startTime + 3600;

      await expect(
        votingRecord.connect(voter1).createProposal(
          PROPOSAL_ID,
          PROPOSAL_TITLE,
          startTime,
          endTime,
          METADATA
        )
      ).to.be.reverted;
    });
  });

  describe("Voting", function () {
    let startTime: number;
    let endTime: number;

    beforeEach(async function () {
      startTime = await time.latest() + 100;
      endTime = startTime + 3600;

      await votingRecord.createProposal(
        PROPOSAL_ID,
        PROPOSAL_TITLE,
        startTime,
        endTime,
        METADATA
      );

      await time.increaseTo(startTime);
    });

    it("Should record votes correctly", async function () {
      await expect(
        votingRecord.recordVote(PROPOSAL_ID, voter1.address, 1)
      )
        .to.emit(votingRecord, "VoteRecorded")
        .withArgs(1, PROPOSAL_ID, voter1.address, 1, await time.latest() + 1);

      const result = await votingRecord.getVoteResult(PROPOSAL_ID);
      expect(result.totalVotes).to.equal(1);
      expect(result.yesVotes).to.equal(1);

      const voterInfo = await votingRecord.getVoterInfo(PROPOSAL_ID, voter1.address);
      expect(voterInfo.hasVoted).to.equal(true);
      expect(voterInfo.voteChoice).to.equal(1);
    });

    it("Should handle different vote choices", async function () {
      await votingRecord.recordVote(PROPOSAL_ID, voter1.address, 0); // No
      await votingRecord.recordVote(PROPOSAL_ID, voter2.address, 1); // Yes
      await votingRecord.recordVote(PROPOSAL_ID, voter3.address, 2); // Abstain

      const result = await votingRecord.getVoteResult(PROPOSAL_ID);
      expect(result.totalVotes).to.equal(3);
      expect(result.noVotes).to.equal(1);
      expect(result.yesVotes).to.equal(1);
      expect(result.abstainVotes).to.equal(1);
    });

    it("Should prevent double voting", async function () {
      await votingRecord.recordVote(PROPOSAL_ID, voter1.address, 1);

      await expect(
        votingRecord.recordVote(PROPOSAL_ID, voter1.address, 0)
      ).to.be.revertedWith("Voter has already voted");
    });

    it("Should reject votes before voting starts", async function () {
      const futureStartTime = await time.latest() + 10000;
      const futureEndTime = futureStartTime + 3600;

      await votingRecord.createProposal(
        "PROP-002",
        "Future Proposal",
        futureStartTime,
        futureEndTime,
        METADATA
      );

      await expect(
        votingRecord.recordVote("PROP-002", voter1.address, 1)
      ).to.be.revertedWith("Voting has not started");
    });

    it("Should reject votes after voting ends", async function () {
      await time.increaseTo(endTime + 1);

      await expect(
        votingRecord.recordVote(PROPOSAL_ID, voter1.address, 1)
      ).to.be.revertedWith("Voting has ended");
    });

    it("Should reject invalid vote choices", async function () {
      await expect(
        votingRecord.recordVote(PROPOSAL_ID, voter1.address, 3)
      ).to.be.revertedWith("Invalid vote choice");
    });

    it("Should only allow owner to record votes", async function () {
      await expect(
        votingRecord.connect(voter1).recordVote(PROPOSAL_ID, voter1.address, 1)
      ).to.be.reverted;
    });
  });

  describe("Batch Voting", function () {
    let startTime: number;
    let endTime: number;

    beforeEach(async function () {
      startTime = await time.latest() + 100;
      endTime = startTime + 3600;

      await votingRecord.createProposal(
        PROPOSAL_ID,
        PROPOSAL_TITLE,
        startTime,
        endTime,
        METADATA
      );

      await time.increaseTo(startTime);
    });

    it("Should record batch votes correctly", async function () {
      const voters = [voter1.address, voter2.address, voter3.address];
      const choices = [0, 1, 2];

      await votingRecord.recordBatchVotes(PROPOSAL_ID, voters, choices);

      const result = await votingRecord.getVoteResult(PROPOSAL_ID);
      expect(result.totalVotes).to.equal(3);
      expect(result.noVotes).to.equal(1);
      expect(result.yesVotes).to.equal(1);
      expect(result.abstainVotes).to.equal(1);
    });

    it("Should reject mismatched array lengths", async function () {
      const voters = [voter1.address, voter2.address];
      const choices = [0, 1, 2];

      await expect(
        votingRecord.recordBatchVotes(PROPOSAL_ID, voters, choices)
      ).to.be.revertedWith("Arrays length mismatch");
    });
  });

  describe("Finalization", function () {
    let startTime: number;
    let endTime: number;

    beforeEach(async function () {
      startTime = await time.latest() + 100;
      endTime = startTime + 3600;

      await votingRecord.createProposal(
        PROPOSAL_ID,
        PROPOSAL_TITLE,
        startTime,
        endTime,
        METADATA
      );

      await time.increaseTo(startTime);

      await votingRecord.recordVote(PROPOSAL_ID, voter1.address, 1);
      await votingRecord.recordVote(PROPOSAL_ID, voter2.address, 0);
    });

    it("Should finalize voting after end time", async function () {
      await time.increaseTo(endTime + 1);

      await expect(
        votingRecord.finalizeVoting(PROPOSAL_ID)
      )
        .to.emit(votingRecord, "VoteFinalized")
        .withArgs(1, PROPOSAL_ID, 2, 1, 1, 0);

      const result = await votingRecord.getVoteResult(PROPOSAL_ID);
      expect(result.finalized).to.equal(true);
    });

    it("Should reject finalization before end time", async function () {
      await expect(
        votingRecord.finalizeVoting(PROPOSAL_ID)
      ).to.be.revertedWith("Voting period not ended");
    });

    it("Should reject voting after finalization", async function () {
      await time.increaseTo(endTime + 1);
      await votingRecord.finalizeVoting(PROPOSAL_ID);

      await expect(
        votingRecord.recordVote(PROPOSAL_ID, voter3.address, 1)
      ).to.be.revertedWith("Voting has been finalized");
    });

    it("Should reject double finalization", async function () {
      await time.increaseTo(endTime + 1);
      await votingRecord.finalizeVoting(PROPOSAL_ID);

      await expect(
        votingRecord.finalizeVoting(PROPOSAL_ID)
      ).to.be.revertedWith("Already finalized");
    });

    it("Should only allow owner to finalize", async function () {
      await time.increaseTo(endTime + 1);

      await expect(
        votingRecord.connect(voter1).finalizeVoting(PROPOSAL_ID)
      ).to.be.reverted;
    });
  });

  describe("Metadata", function () {
    beforeEach(async function () {
      const startTime = await time.latest() + 100;
      const endTime = startTime + 3600;

      await votingRecord.createProposal(
        PROPOSAL_ID,
        PROPOSAL_TITLE,
        startTime,
        endTime,
        METADATA
      );
    });

    it("Should update metadata", async function () {
      const newMetadata = "Updated metadata";
      await votingRecord.updateMetadata(PROPOSAL_ID, newMetadata);

      const result = await votingRecord.getVoteResult(PROPOSAL_ID);
      expect(result.metadata).to.equal(newMetadata);
    });

    it("Should only allow owner to update metadata", async function () {
      await expect(
        votingRecord.connect(voter1).updateMetadata(PROPOSAL_ID, "New metadata")
      ).to.be.reverted;
    });
  });

  describe("Query Functions", function () {
    beforeEach(async function () {
      const startTime = await time.latest() + 100;
      const endTime = startTime + 3600;

      await votingRecord.createProposal(
        PROPOSAL_ID,
        PROPOSAL_TITLE,
        startTime,
        endTime,
        METADATA
      );

      await time.increaseTo(startTime);
      await votingRecord.recordVote(PROPOSAL_ID, voter1.address, 1);
    });

    it("Should check if voter has voted", async function () {
      expect(await votingRecord.hasVoted(PROPOSAL_ID, voter1.address)).to.equal(true);
      expect(await votingRecord.hasVoted(PROPOSAL_ID, voter2.address)).to.equal(false);
    });

    it("Should return false for non-existent proposal", async function () {
      expect(await votingRecord.hasVoted("INVALID", voter1.address)).to.equal(false);
    });

    it("Should reject queries for non-existent proposals", async function () {
      await expect(
        votingRecord.getVoteResult("INVALID")
      ).to.be.revertedWith("Proposal does not exist");

      await expect(
        votingRecord.getVoterInfo("INVALID", voter1.address)
      ).to.be.revertedWith("Proposal does not exist");
    });
  });

  describe("Upgradeability", function () {
    it("Should be upgradeable by owner", async function () {
      const VotingRecordV2Factory = await ethers.getContractFactory("VotingRecord");

      await expect(
        upgrades.upgradeProxy(
          await votingRecord.getAddress(),
          VotingRecordV2Factory
        )
      ).to.not.be.reverted;
    });

    it("Should maintain state after upgrade", async function () {
      const startTime = await time.latest() + 100;
      const endTime = startTime + 3600;

      await votingRecord.createProposal(
        PROPOSAL_ID,
        PROPOSAL_TITLE,
        startTime,
        endTime,
        METADATA
      );

      const VotingRecordV2Factory = await ethers.getContractFactory("VotingRecord");
      const upgraded = await upgrades.upgradeProxy(
        await votingRecord.getAddress(),
        VotingRecordV2Factory
      ) as unknown as VotingRecord;

      expect(await upgraded.totalProposals()).to.equal(1);
      const result = await upgraded.getVoteResult(PROPOSAL_ID);
      expect(result.proposalId).to.equal(PROPOSAL_ID);
    });
  });
});
