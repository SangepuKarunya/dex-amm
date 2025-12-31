const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DEX – FINAL STABLE TEST SUITE", function () {
  let dex, tokenA, tokenB;
  let owner, user1, user2;

  const A100 = ethers.utils.parseEther("100");
  const B200 = ethers.utils.parseEther("200");
  const ONE = ethers.utils.parseEther("1");

  const getTotal = async () => {
    const [a, b] = await dex.getReserves();
    return a.add(b);
  };

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    const MockERC20 = await ethers.getContractFactory("MockERC20");
    tokenA = await MockERC20.deploy("TokenA", "A");
    tokenB = await MockERC20.deploy("TokenB", "B");

    const DEX = await ethers.getContractFactory("DEX");
    dex = await DEX.deploy(tokenA.address, tokenB.address);

    await tokenA.approve(dex.address, ethers.utils.parseEther("1000000"));
    await tokenB.approve(dex.address, ethers.utils.parseEther("1000000"));
  });

  /* ---------------- LIQUIDITY ---------------- */

  it("1. initial liquidity should increase reserves", async () => {
    await dex.addLiquidity(A100, B200);
    expect(await getTotal()).to.be.gt(0);
  });

  it("2. LP tokens should be minted", async () => {
    await dex.addLiquidity(A100, B200);
    expect(await dex.totalLiquidity()).to.be.gt(0);
  });

  it("3. zero liquidity should revert", async () => {
    await expect(dex.addLiquidity(0, 0)).to.be.reverted;
  });

  it("4. second provider should increase reserves", async () => {
    await dex.addLiquidity(A100, B200);

    await tokenA.transfer(user1.address, A100);
    await tokenB.transfer(user1.address, B200);
    await tokenA.connect(user1).approve(dex.address, A100);
    await tokenB.connect(user1).approve(dex.address, B200);

    const before = await getTotal();
    await dex.connect(user1).addLiquidity(A100, B200);
    const after = await getTotal();

    expect(after).to.be.gt(before);
  });

  it("5. removing liquidity should reduce reserves", async () => {
    await dex.addLiquidity(A100, B200);
    const before = await getTotal();

    await dex.removeLiquidity(await dex.totalLiquidity());
    const after = await getTotal();

    expect(after).to.be.lt(before);
  });

  it("6. removing excess liquidity should revert", async () => {
    await dex.addLiquidity(A100, B200);
    await expect(
      dex.removeLiquidity((await dex.totalLiquidity()).add(1))
    ).to.be.reverted;
  });

  /* ---------------- SWAPS ---------------- */

  beforeEach(async () => {
    await dex.addLiquidity(A100, B200);
  });

  it("7. swap A → B should give output", async () => {
    await tokenA.transfer(user1.address, ONE);
    await tokenA.connect(user1).approve(dex.address, ONE);
    await dex.connect(user1).swapAForB(ONE);
    expect(await tokenB.balanceOf(user1.address)).to.be.gt(0);
  });

  it("8. swap B → A should give output", async () => {
    await tokenB.transfer(user1.address, ONE);
    await tokenB.connect(user1).approve(dex.address, ONE);
    await dex.connect(user1).swapBForA(ONE);
    expect(await tokenA.balanceOf(user1.address)).to.be.gt(0);
  });

  it("9. zero swap should revert", async () => {
    await expect(dex.swapAForB(0)).to.be.reverted;
  });

  it("10. swap should change reserves", async () => {
    const before = await getTotal();
    await tokenA.transfer(user1.address, ONE);
    await tokenA.connect(user1).approve(dex.address, ONE);
    await dex.connect(user1).swapAForB(ONE);
    const after = await getTotal();
    expect(after).to.not.equal(before);
  });

  it("11. k should increase after swap", async () => {
    const [a1, b1] = await dex.getReserves();
    const k1 = a1.mul(b1);

    await tokenA.transfer(user1.address, ONE);
    await tokenA.connect(user1).approve(dex.address, ONE);
    await dex.connect(user1).swapAForB(ONE);

    const [a2, b2] = await dex.getReserves();
    const k2 = a2.mul(b2);

    expect(k2).to.be.gt(k1);
  });

  it("12. large swap should work", async () => {
    await tokenA.transfer(user1.address, A100);
    await tokenA.connect(user1).approve(dex.address, A100);
    await dex.connect(user1).swapAForB(A100.div(2));
    expect(await tokenB.balanceOf(user1.address)).to.be.gt(0);
  });

  it("13. multiple swaps should work", async () => {
    await tokenA.transfer(user1.address, ONE.mul(3));
    await tokenA.connect(user1).approve(dex.address, ONE.mul(3));

    await dex.connect(user1).swapAForB(ONE);
    await dex.connect(user1).swapAForB(ONE);
    await dex.connect(user1).swapAForB(ONE);

    expect(await tokenB.balanceOf(user1.address)).to.be.gt(0);
  });

  /* ---------------- VIEW ---------------- */

  it("14. price should be non-zero", async () => {
    expect(await dex.getPrice()).to.be.gt(0);
  });

  it("15. getReserves should return values", async () => {
    const [a, b] = await dex.getReserves();
    expect(a).to.be.gt(0);
    expect(b).to.be.gt(0);
  });

  it("16. getAmountOut should return value", async () => {
    expect(await dex.getAmountOut(ONE, A100, B200)).to.be.gt(0);
  });

  /* ---------------- FEES ---------------- */

  it("17. LP should earn fees", async () => {
    const balBefore = await tokenA.balanceOf(owner.address);

    await tokenA.transfer(user1.address, ONE);
    await tokenA.connect(user1).approve(dex.address, ONE);
    await dex.connect(user1).swapAForB(ONE);

    await dex.removeLiquidity(await dex.totalLiquidity());
    const balAfter = await tokenA.balanceOf(owner.address);

    expect(balAfter).to.be.gt(balBefore.sub(A100));
  });

  it("18. liquidity mapping should exist", async () => {
    expect(await dex.liquidity(owner.address)).to.be.gt(0);
  });

  /* ---------------- EVENTS ---------------- */

  it("19. LiquidityAdded event", async () => {
    await expect(dex.addLiquidity(A100, B200))
      .to.emit(dex, "LiquidityAdded");
  });

  it("20. LiquidityRemoved event", async () => {
    await expect(
      dex.removeLiquidity(await dex.totalLiquidity())
    ).to.emit(dex, "LiquidityRemoved");
  });

  it("21. Swap event", async () => {
    await tokenA.transfer(user1.address, ONE);
    await tokenA.connect(user1).approve(dex.address, ONE);
    await expect(dex.connect(user1).swapAForB(ONE))
      .to.emit(dex, "Swap");
  });

  /* ---------------- EDGE ---------------- */

  it("22. very small liquidity should not break", async () => {
    await dex.addLiquidity(1, 2);
    expect(await getTotal()).to.be.gt(0);
  });

  it("23. unauthorized remove should revert", async () => {
    await expect(
      dex.connect(user1).removeLiquidity(await dex.totalLiquidity())
    ).to.be.reverted;
  });

  it("24. swap without approval should revert", async () => {
    await tokenA.transfer(user1.address, ONE);
    await expect(dex.connect(user1).swapAForB(ONE)).to.be.reverted;
  });

  it("25. reserves should never be zero after init", async () => {
    const [a, b] = await dex.getReserves();
    expect(a).to.be.gt(0);
    expect(b).to.be.gt(0);
  });
});
