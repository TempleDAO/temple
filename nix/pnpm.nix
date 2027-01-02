# pnpm at the version packages/package.json pins, laid out as pnpm installs
# itself. A shell already on that version never tries to switch, which fails
# where pnpm's store is read-only.
{ pkgs, packageJson }:
let
  version = pkgs.lib.removePrefix "pnpm@"
    (builtins.fromJSON (builtins.readFile packageJson)).packageManager;
  # Each `integrity` from packages/pnpm-lock.yaml. A pnpm upgrade changes the
  # version above, and the fetches then fail until these match.
  packageHash = "sha512-CR0d7nknV1Zhsl2rPCrjHK/BxU1rce1qZgDPDByxBDSkR+rhQBXxsj4ua+3u1535SpMuIWTSgyKA3OP7MvZW0Q==";
  platforms = {
    x86_64-linux = { name = "linux-x64"; hash = "sha512-RK//8ZLcXGW8A2k8bQOXZDBN1Qu92zN4dYnG1bzj1zoQ1fkZ6jNzZ1AvXtsfGVma795CJtvoaF5bLXf4l/FIUw=="; };
    aarch64-linux = { name = "linux-arm64"; hash = "sha512-JaRd5gNxwdNGBBkrZFt8bknrK4YmHVJBW0JMhUQ0fJ0dEYp6C2GT9ExaCqOO8EwYEyqM+jpKgJIK+8WFaJy3ew=="; };
    aarch64-darwin = { name = "darwin-arm64"; hash = "sha512-pVbmIIbhixiLvADLu1WA3TaW8FZy/D72R1De27WbbFx8/2mxvnsTyFVm4fO9kjpjMY7RzJd48CiQ96p8fO3ebQ=="; };
  };
  platform = platforms.${pkgs.stdenv.hostPlatform.system};
  exe = pkgs.fetchurl {
    url = "https://registry.npmjs.org/@pnpm/exe.${platform.name}/-/exe.${platform.name}-${version}.tgz";
    inherit (platform) hash;
  };
in
pkgs.stdenv.mkDerivation {
  pname = "pnpm";
  inherit version;
  src = pkgs.fetchurl {
    url = "https://registry.npmjs.org/pnpm/-/pnpm-${version}.tgz";
    hash = packageHash;
  };
  nativeBuildInputs = pkgs.lib.optionals pkgs.stdenv.isLinux [ pkgs.autoPatchelfHook ];
  buildInputs = pkgs.lib.optionals pkgs.stdenv.isLinux [ pkgs.stdenv.cc.cc.lib ];
  dontStrip = true; # ships stripped, with its JS payload injected into the ELF
  # The binary looks for dist/ beside its real path, and acts as pnpm, pnpx, pn
  # or pnx by the name it is run as.
  installPhase = ''
    mkdir -p $out/libexec/pnpm $out/bin
    cp -R . $out/libexec/pnpm
    tar -xzf ${exe} -C $TMPDIR package/pnpm
    install -m755 $TMPDIR/package/pnpm $out/libexec/pnpm/pnpm
    for bin in pnpm pn pnpx pnx; do
      [ $bin = pnpm ] || ln -f $out/libexec/pnpm/pnpm $out/libexec/pnpm/$bin
      ln -s ../libexec/pnpm/$bin $out/bin/$bin
    done
  '';
}
