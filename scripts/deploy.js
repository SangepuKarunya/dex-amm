const hre = require("hardhat");

async function main() {
  const MockERC20 = await hre.ethers.getContractFactory("MockERC20");
  const tokenA = await MockERC20.deploy("Token A", "TKA");
  const tokenB = await MockERC20.deploy("Token B", "TKB");

  const DEX = await hre.ethers.getContractFactory("DEX");
  const dex = await DEX.deploy(tokenA.address, tokenB.address);

  console.log("TokenA:", tokenA.address);
  console.log("TokenB:", tokenB.address);
  console.log("DEX:", dex.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
