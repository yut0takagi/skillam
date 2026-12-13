cask "skillam" do
  # Until the universal build lands the release ships one .dmg per
  # architecture. electron-builder drops the `-${arch}` part of the default
  # artifact name for the default architecture only, so the arm64 file carries
  # a suffix and the x64 file carries none — hence no `intel:` value here, which
  # leaves `#{arch}` interpolating to nothing on Intel.
  arch arm: "-arm64"

  version "0.3.0"
  sha256 arm:   "27fd7bed0f846746f0a6512c740cad2e23e63c238f9e4cc5f2cbb6394860b7cf",
         intel: "a38945d67a1913e3c3fe087eca13757e50370824318674c7515e3fae475fb15a"

  url "https://github.com/yut0takagi/skillam/releases/download/v#{version}/skillam-#{version}#{arch}.dmg"
  name "skillam"
  desc "Manage Claude Code skills, MCP servers, agents, permissions as IAM-like roles"
  homepage "https://github.com/yut0takagi/skillam"

  livecheck do
    url :url
    strategy :github_latest
  end

  # Electron 44 — which this app pins — supports macOS Ventura and up. A bare
  # symbol here already means "or newer"; Cask's depends_on parses it with a
  # `>=` comparator by default.
  depends_on macos: :ventura

  app "skillam.app"
  # `skillam check` (drift detection). The script runs the CLI bundled in the
  # app on the app's own Electron in Node mode, so no separate Node is needed.
  # Releases before 0.3.0 do not contain it.
  binary "#{appdir}/skillam.app/Contents/Resources/bin/skillam"

  # `brew uninstall` leaves all of this alone; only an explicit
  # `brew uninstall --zap` removes it.
  #
  # ~/.skillam/skillam.db holds the apply history — the record of what skillam
  # wrote into each project and into ~/.claude. Deleting it does not undo those
  # writes; it only makes them unattributable, so the next apply can no longer
  # tell "skillam put this here" from "the user put this here" and will leave
  # the old entries behind for someone to clean up by hand. The caveats say so
  # before anyone reaches for --zap.
  # The Application Support path is not a typo. The desktop app never calls
  # `app.setPath("userData", ...)`, so Electron falls back to `app.getName()`,
  # which returns the packaged package.json `name` — `@skillam/desktop`.
  # Chromium then treats the slash as a path separator and nests the profile
  # one level down. Verified against an installed 0.2.0 build; trashing the
  # `@skillam` scope directory covers it and leaves nothing behind.
  zap trash: [
    "~/.skillam",
    "~/Library/Application Support/@skillam",
    "~/Library/Caches/dev.yut0takagi.skillam",
    "~/Library/HTTPStorages/dev.yut0takagi.skillam",
    "~/Library/Preferences/dev.yut0takagi.skillam.plist",
    "~/Library/Saved Application State/dev.yut0takagi.skillam.savedState",
  ]

  caveats <<~EOS
    skillam keeps its data in ~/.skillam/skillam.db, which includes the record
    of every setting it has applied to your projects and to ~/.claude.

      brew uninstall --cask skillam         keeps that data
      brew uninstall --zap --cask skillam   deletes it

    Removing the database does not revert anything skillam already wrote. It
    only discards the record of it, so those settings stay on disk with nothing
    left to identify them as skillam's. Run `skillam check` and export the
    roles you care about before zapping.

    The encryption key for stored MCP secrets lives in the login Keychain and
    is not removed by either command. To delete it:

      security delete-generic-password -s skillam -a master-key
  EOS
end
