{
  description = "uicheck: catch universal UI bugs in web apps";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs, ... }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (s: f nixpkgs.legacyPackages.${s});
    in
    {
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.nodejs_22
            pkgs.just
          ]
          # The browser tests need Chromium. Linux only.
          ++ pkgs.lib.optionals pkgs.stdenv.hostPlatform.isLinux [ pkgs.chromium ];
          shellHook = pkgs.lib.optionalString pkgs.stdenv.hostPlatform.isLinux ''export CHROMIUM_PATH="${pkgs.chromium}/bin/chromium"'';
        };
      });

      # `nix run .#static -- <dir>` and `nix run .#audit -- <uicheck.json>`.
      packages = forAllSystems (
        pkgs:
        let
          lib = pkgs.buildNpmPackage {
            pname = "uicheck";
            version = "0.1.0";
            nodejs = pkgs.nodejs_22;
            src = ./.;
            npmDepsHash = "sha256-Qz58AgpkDum09dskdJ80ub7bMn9TPrPpwh0Tx+2rugY=";
            dontNpmBuild = true;
            installPhase = ''
              mkdir -p $out/lib && cp -r src node_modules package.json $out/lib/
            '';
          };
          chromium = pkgs.lib.optionalString pkgs.stdenv.hostPlatform.isLinux ''export CHROMIUM_PATH="''${CHROMIUM_PATH:-${pkgs.chromium}/bin/chromium}"'';
          run =
            name: script: extra:
            pkgs.writeShellApplication {
              inherit name;
              text = ''
                ${extra}
                exec ${pkgs.nodejs_22}/bin/node ${lib}/lib/src/${script} "$@"
              '';
            };
        in
        {
          static = run "uicheck-static" "static.mjs" "";
          audit = run "uicheck-audit" "audit.mjs" chromium;
          shots = run "uicheck-shots" "shots.mjs" chromium;
        }
      );

      apps = forAllSystems (pkgs: {
        static = {
          type = "app";
          program = "${self.packages.${pkgs.stdenv.hostPlatform.system}.static}/bin/uicheck-static";
        };
        audit = {
          type = "app";
          program = "${self.packages.${pkgs.stdenv.hostPlatform.system}.audit}/bin/uicheck-audit";
        };
        shots = {
          type = "app";
          program = "${self.packages.${pkgs.stdenv.hostPlatform.system}.shots}/bin/uicheck-shots";
        };
      });

      # `nix fmt` formats the whole tree.
      formatter = forAllSystems (pkgs: pkgs.nixfmt-tree);

      # `nix flake check` fails if a file is not formatted. It runs the same formatter as `nix fmt`.
      checks = forAllSystems (pkgs: {
        format =
          pkgs.runCommand "check-format"
            { nativeBuildInputs = [ self.formatter.${pkgs.stdenv.hostPlatform.system} ]; }
            ''
              cp -r ${self} src && chmod -R +w src && cd src
              HOME=$TMPDIR treefmt --ci --tree-root .
              touch $out
            '';
      });
    };
}
