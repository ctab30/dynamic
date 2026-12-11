// A packaged Dynamic must never adopt T3 Code's home. T3 tooling exports T3CODE_HOME
// (often ~/.t3) into shells that may launch Dynamic; only DYNAMIC_HOME picks its home.
if (!process.defaultApp) {
  delete process.env.T3CODE_HOME;
}

require("./compileCache.cjs");
require("./main.cjs");
