{
  description = "Temple monorepo development shell";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs { inherit system; };
      in {
        devShells.default = pkgs.mkShell {
          packages = [
            pkgs.nodejs_26 # matches packages/package.json engines.node major
            # protocol/. nixpkgs runs Yarn on its default Node, not the shell's.
            (pkgs.yarn.override { nodejs = pkgs.nodejs_26; })
            pkgs.jq # packages/contracts' install-abis script
            (import ./pnpm.nix { inherit pkgs; packageJson = ../packages/package.json; })
            (import ./foundry.nix { inherit pkgs; })
          ];
        };
      });
}
