# Foundry's release binaries, because nixpkgs carries another version. Keep
# the version equal to `version:` in the protocol CI workflows and .prototools.
{ pkgs }:
let
  version = "1.8.4";
  # From the .sha256 file beside each release archive.
  platforms = {
    x86_64-linux = { name = "linux_amd64"; sha256 = "699e2207a6a9b27ca17c48c81e56f1677ed9c58b623b59128b4e15ec9da0625e"; };
    aarch64-linux = { name = "linux_arm64"; sha256 = "d998f88314c057dc37c1de9a2044f49b273505965ff94bea5c3c5aefa9d1debd"; };
    aarch64-darwin = { name = "darwin_arm64"; sha256 = "b6a1b35d85c6b7dbe4b34ccf6c389407d530f906b56c319a5c74c7eec854de3b"; };
  };
  platform = platforms.${pkgs.stdenv.hostPlatform.system};
in
pkgs.stdenv.mkDerivation {
  pname = "foundry";
  inherit version;
  src = pkgs.fetchurl {
    url = "https://github.com/foundry-rs/foundry/releases/download/v${version}/foundry_v${version}_${platform.name}.tar.gz";
    inherit (platform) sha256;
  };
  sourceRoot = ".";
  nativeBuildInputs = pkgs.lib.optionals pkgs.stdenv.isLinux [ pkgs.autoPatchelfHook ];
  buildInputs = pkgs.lib.optionals pkgs.stdenv.isLinux [ pkgs.stdenv.cc.cc.lib pkgs.udev ];
  dontStrip = true;
  installPhase = ''
    install -Dm755 -t $out/bin forge cast anvil chisel
  '';
}
