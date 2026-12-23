class Slskdn < Formula
  desc "slskdn++ — Curated distribution of slskdN with advanced features"
  homepage "https://github.com/burgercrisis/slskdNPlusPlus"
  license "AGPL-3.0-or-later"
  version "2026122200-slskdn.355"

  on_macos do
    on_arm do
      url "https://github.com/burgercrisis/slskdNPlusPlus/releases/download/2026122200-slskdn.355/slskdn-main-osx-arm64.zip"
      sha256 "0000000000000000000000000000000000000000000000000000000000000000"
    end
    on_intel do
      url "https://github.com/burgercrisis/slskdNPlusPlus/releases/download/2026122200-slskdn.355/slskdn-main-osx-x64.zip"
      sha256 "0000000000000000000000000000000000000000000000000000000000000000"
    end
  end

  on_linux do
    url "https://github.com/burgercrisis/slskdNPlusPlus/releases/download/2026122200-slskdn.355/slskdn-main-linux-glibc-x64.zip"
    sha256 "0000000000000000000000000000000000000000000000000000000000000000"
  end

  def install
    libexec.install Dir["*"]
    (bin/"slskd").write_exec_script libexec/"slskd"
    (bin/"slskdn").write_exec_script libexec/"slskd"
    if (libexec/"vpn-agent/slskdN-vpn-agent").exist?
      (bin/"slskdN-vpn-agent").write_exec_script libexec/"vpn-agent/slskdN-vpn-agent"
    end
  end

  test do
    assert_match "slskd", shell_output("#{bin}/slskd --help", 1)
    if (bin/"slskdN-vpn-agent").exist?
      assert_match "slskdN-vpn-agent", shell_output("#{bin}/slskdN-vpn-agent --help")
    end
  end
end
