// More themes. They are apart from the terminal, so that only pages that offer them load them.
import { BLOOD, number } from './theme.js'

// The themes of Blood's own terminal, bterm (github.com/anomalyco/blood, MIT licence, (c) 2026 Anomaly).
// Each: dark; ink, base, cursor, its text, selection, match, link; strength; ansi.
const LIST = {
  'Blood Dark': [1, 'e0e4eb 0f1116 f0525f 0f1116 4a4e5a 9a7a24 84b0f0', 0.55, '2c2d34 f46e73 7dcfa1 edc478 84b0f0 d394d6 85cfda c6c7cb 80838c fc9192 97e5b8 fada99 a2c6fb e4afe6 a5e4ee f1f2f4'],
  'Blood Light': [0, '1f2328 fafbfd c41e3a ffffff bfc3ce ffcc40 2d60b4', 0.55, '25262a b32035 227549 8c5e1a 2d60b4 903b8f 1f7183 84868c 56585e cc2b40 238050 9a6418 346ecd a445a3 1b7b8f 9d9ea3'],
  'Catppuccin Mocha': [1, 'cdd6f4 1e1e2e f5e0dc 1e1e2e 585b70 8f7438 89b4fa', 0.5, '45475a f38ba8 a6e3a1 f9e2af 89b4fa f5c2e7 94e2d5 a6adc8 585b70 f38ba8 a6e3a1 f9e2af 89b4fa f5c2e7 94e2d5 bac2de'],
  'Catppuccin Latte': [0, '4c4f69 eff1f5 dc8a78 eff1f5 acb0be f2c252 1e66f5', 0.5, '5c5f77 d20f39 40a02b df8e1d 1e66f5 ea76cb 179299 acb0be 6c6f85 d20f39 40a02b df8e1d 1e66f5 ea76cb 179299 bcc0cc'],
  'Tokyo Night': [1, 'c0caf5 1a1b26 c0caf5 1a1b26 33467c 9a6b2f 7aa2f7', 0.6, '15161e f7768e 9ece6a e0af68 7aa2f7 bb9af7 7dcfff a9b1d6 414868 f7768e 9ece6a e0af68 7aa2f7 bb9af7 7dcfff c0caf5'],
  'Rose Pine': [1, 'e0def4 191724 524f67 e0def4 403d52 8c6d3f 9ccfd8', 0.6, '26233a eb6f92 31748f f6c177 9ccfd8 c4a7e7 ebbcba e0def4 6e6a86 eb6f92 31748f f6c177 9ccfd8 c4a7e7 ebbcba e0def4'],
  'Gruvbox Dark': [1, 'ebdbb2 282828 ebdbb2 282828 665c54 9d6b18 83a598', 0.5, '282828 cc241d 98971a d79921 458588 b16286 689d6a a89984 928374 fb4934 b8bb26 fabd2f 83a598 d3869b 8ec07c ebdbb2'],
  'Gruvbox Light': [0, '3c3836 fbf1c7 3c3836 fbf1c7 d5c4a1 fabd2f 076678', 0.6, 'fbf1c7 cc241d 98971a d79921 458588 b16286 689d6a 7c6f64 928374 9d0006 79740e b57614 076678 8f3f71 427b58 3c3836'],
  'Dracula': [1, 'f8f8f2 282a36 f8f8f2 282a36 44475a 9c862a 8be9fd', 0.65, '21222c ff5555 50fa7b f1fa8c bd93f9 ff79c6 8be9fd f8f8f2 6272a4 ff6e6e 69ff94 ffffa5 d6acff ff92df a4ffff ffffff'],
  'Nord': [1, 'd8dee9 2e3440 d8dee9 2e3440 4c566a 967e43 88c0d0', 0.55, '3b4252 bf616a a3be8c ebcb8b 81a1c1 b48ead 88c0d0 e5e9f0 4c566a bf616a a3be8c ebcb8b 81a1c1 b48ead 8fbcbb eceff4'],
  'One Dark': [1, 'abb2bf 282c34 528bff 282c34 3e4451 967b36 61afef', 0.65, '282c34 e06c75 98c379 e5c07b 61afef c678dd 56b6c2 abb2bf 5c6370 e06c75 98c379 e5c07b 61afef c678dd 56b6c2 dcdfe4'],
  'Solarized Dark': [1, '839496 002b36 839496 002b36 586e75 856f00 268bd2', 0.35, '073642 dc322f 859900 b58900 268bd2 d33682 2aa198 eee8d5 002b36 cb4b16 586e75 657b83 839496 6c71c4 93a1a1 fdf6e3'],
  'Solarized Light': [0, '657b83 fdf6e3 657b83 fdf6e3 93a1a1 e5c14d 268bd2', 0.28, '073642 dc322f 859900 b58900 268bd2 d33682 2aa198 eee8d5 002b36 cb4b16 586e75 657b83 839496 6c71c4 93a1a1 fdf6e3'],
  'GitHub Dark': [1, 'e6edf3 0d1117 58a6ff 0d1117 388bfd 9e6a03 58a6ff', 0.35, '484f58 ff7b72 3fb950 d29922 58a6ff bc8cff 39c5cf b1bac4 6e7681 ffa198 56d364 e3b341 79c0ff d2a8ff 56d4dd f0f6fc'],
  'GitHub Light': [0, '1f2328 ffffff 0969da ffffff 0969da fac832 0969da', 0.22, '24292f cf222e 116329 4d2d00 0969da 8250df 1b7c83 6e7781 57606a a40e26 1a7f37 633c01 218bff a475f9 3192aa 8c959f'],
  'Catppuccin Frappe': [1, 'c6d0f5 303446 c6d0f5 303446 626880 85713a 8caaee', 0.5, '51576d e78284 a6d189 e5c890 8caaee f4b8e4 81c8be b5bfe2 626880 e78284 a6d189 e5c890 8caaee f4b8e4 81c8be a5adce'],
  'Catppuccin Macchiato': [1, 'cad3f5 24273a cad3f5 24273a 5b6078 85713a 8aadf4', 0.5, '494d64 ed8796 a6da95 eed49f 8aadf4 f5bde6 8bd5ca b8c0e0 5b6078 ed8796 a6da95 eed49f 8aadf4 f5bde6 8bd5ca a5adcb'],
  'Tokyo Night Storm': [1, 'c0caf5 24283b c0caf5 24283b 364a82 9a6b2f 7aa2f7', 0.6, '1d202f f7768e 9ece6a e0af68 7aa2f7 bb9af7 7dcfff a9b1d6 414868 f7768e 9ece6a e0af68 7aa2f7 bb9af7 7dcfff c0caf5'],
  'Tokyo Night Moon': [1, 'c8d3f5 222436 c8d3f5 222436 2d3f76 9a6b2f 82aaff', 0.6, '1b1d2b ff757f c3e88d ffc777 82aaff c099ff 86e1fc c8d3f5 444a73 ff757f c3e88d ffc777 82aaff c099ff 86e1fc c8d3f5'],
  'Tokyo Night Day': [0, '3760bf e1e2e7 3760bf e1e2e7 b6bce0 e8bd62 2e7de9', 0.45, '3760bf f52a65 587539 8c6c3e 2e7de9 9854f1 007197 6172b0 a1a6c5 f52a65 587539 8c6c3e 2e7de9 9854f1 007197 6172b0'],
  'Rose Pine Moon': [1, 'e0def4 232136 e0def4 232136 44415a 8c6d3f 9ccfd8', 0.6, '393552 eb6f92 3e8fb0 f6c177 9ccfd8 c4a7e7 ea9a97 e0def4 6e6a86 eb6f92 3e8fb0 f6c177 9ccfd8 c4a7e7 ea9a97 e0def4'],
  'Rose Pine Dawn': [0, '575279 faf4ed 575279 faf4ed dfdad9 e6c46a 286983', 0.9, 'f2e9e1 b4637a 286983 ea9d34 56949f 907aa9 d7827e 575279 9893a5 b4637a 286983 ea9d34 56949f 907aa9 d7827e 575279'],
  'Nord Light': [0, '414858 e5e9f0 3b4252 e5e9f0 81a1c1 eac26a 5e81ac', 0.35, '3b4252 bf616a 96b17f c5a565 81a1c1 b48ead 7bb3c3 a5abb6 4c566a bf616a 96b17f c5a565 81a1c1 b48ead 82afae eceff4'],
  'One Light': [0, '383a42 fafafa 526fff fafafa d3d6da e6c44f 4078f2', 0.7, '383a42 e45649 50a14f c18401 4078f2 a626a4 0184bc a0a1a7 4f525e e45649 50a14f c18401 4078f2 a626a4 0184bc e5e5e6'],
  'Everforest Dark': [1, 'd3c6aa 2d353b d3c6aa 2d353b 475258 7d783a 7fbbb3', 0.55, '475258 e67e80 a7c080 dbbc7f 7fbbb3 d699b6 83c092 d3c6aa 859289 e67e80 a7c080 dbbc7f 7fbbb3 d699b6 83c092 e8e2c8'],
  'Everforest Light': [0, '5c6a72 fdf6e3 5c6a72 fdf6e3 dfddc8 e5c14d 3a94c5', 0.75, '5c6a72 f85552 8da101 dfa000 3a94c5 df69ba 35a77c dfddc8 a6b0a0 f85552 8da101 dfa000 3a94c5 df69ba 35a77c e5dfc5'],
  'Kanagawa Wave': [1, 'dcd7ba 1f1f28 c8c093 1f1f28 363646 7d6c3a 7e9cd8', 0.6, '16161d c34043 76946a c0a36e 7e9cd8 957fb8 6a9589 c8c093 727169 e82424 98bb6c e6c384 7fb4ca 938aa9 7aa89f dcd7ba'],
  'Kanagawa Dragon': [1, 'c5c9c5 181616 c8c093 181616 2d2b29 74653a 8ba4b0', 0.6, '0d0c0c c4746e 8a9a7b c4b28a 8ba4b0 a292a3 8ea4a2 c8c093 a6a69c e46876 87a987 e6c384 7fb4ca 938aa9 7aa89f c5c9c5'],
  'Kanagawa Lotus': [0, '545464 f2ecbc 43436c f2ecbc dcd5a8 dcbf58 4d699b', 0.7, '1f1f28 c84053 6f894e 77713f 4d699b b35b79 597b75 545464 8a8980 d7474b 6e915f 836f4a 6693bf 624c83 5e857a 43436c'],
  'Ayu Dark': [1, 'bfbdb6 0b0e14 e6b450 0b0e14 273747 8c742b 53bdfa', 0.65, '11151c ea6c73 7fd962 f9af4f 53bdfa cda1fa 90e1c6 c7c7c7 686868 f07178 aad94c ffb454 59c2ff d2a6ff 95e6cb ffffff'],
  'Ayu Mirage': [1, 'cccac2 1f2430 ffcc66 1f2430 3d4a66 8c742e 6dcbfa', 0.6, '171b24 ed8274 87d96c facc6e 6dcbfa dabafa 90e1c6 c7c7c7 686868 f28779 d5ff80 ffd173 73d0ff dfbfff 95e6cb ffffff'],
  'Ayu Light': [0, '5c6166 f8f9fa ffaa33 1f2430 035bd6 e6c44f 399ee6', 0.22, '000000 ea6c6d 6cbf43 eca944 3199e1 9e75c7 46ba94 8a9199 686868 f07171 86b300 f2ae49 399ee6 a37acc 4cbf99 d1d1d1'],
  'Monokai Pro': [1, 'fcfcfa 2d2a2e fcfcfa 2d2a2e 5b595c 967b36 78dce8', 0.65, '403e41 ff6188 a9dc76 ffd866 fc9867 ab9df2 78dce8 fcfcfa 727072 ff6188 a9dc76 ffd866 fc9867 ab9df2 78dce8 fcfcfa'],
  'Nightfox': [1, 'cdcfda 192330 cdcfda 192330 2b3b51 7f6e3c 63cdcf', 0.6, '393b44 c94f6d 81b29a dbc074 719cd6 9d79d6 63cdcf cdcfda 575860 d16983 8ebaa4 e0c989 86abdc baa1e2 7ad5d6 e4e4e5'],
  'Dayfox': [0, '3d2b5a f6f2ee 3d2b5a f6f2ee e2d5d1 e6c46a 2848a9', 0.7, '352c3a a5222f 396847 a17a3a 2848a9 6e33c4 287980 b2a1a8 836f96 bf4a55 4f7a59 c08a45 3a5fae 8656c9 3c9097 e7dcd8'],
  'Dawnfox': [0, '575279 faf4ed 575279 faf4ed d0d8d8 e6c46a 286983', 0.9, '6e6a86 b4637a 618774 ea9d34 286983 907aa9 56949f aca4b8 9893a5 c26d85 6d9b83 f0b35a 3a8198 a98bc0 6ba7b0 e5dcd3'],
  'Flexoki Dark': [1, 'cecdc3 100f0f cecdc3 100f0f 282726 7a542f 4385be', 0.65, '1c1b1a d14d41 879a39 d0a215 4385be ce5d97 3aa99f 878580 575653 e8705f a0b143 e5b52e 6c9ed1 e07aa8 56b8ae cecdc3'],
  'Flexoki Light': [0, '100f0f fffcf0 100f0f fffcf0 cecdc3 e6c46a 205ea6', 0.75, '100f0f af3029 66800b ad8301 205ea6 a02f6f 24837b 6f6e69 575653 d14d41 879a39 d0a215 4385be ce5d97 3aa99f cecdc3'],
  'Vesper': [1, 'ffffff 101010 acb1ab 101010 2e2e2e 786332 99ffe4', 0.75, '1c1c1c f5a191 90b99f e6b99d aca1cf e29eca ea83a5 a0a0a0 7e7e7e ff8080 99ffe4 ffc799 b9aeda ecaad6 f591b2 ffffff'],
  'Poimandres': [1, 'a6accd 1a1e28 ffffff 1a1e28 303340 7a6b2a 89ddff', 0.75, '252b37 d0679d 5de4c7 fffac2 89ddff fcc5e9 add7ff ffffff 767c9d d0679d 5de4c7 fffac2 add7ff fae4fc 89ddff ffffff'],
  'Oxocarbon Dark': [1, 'f2f4f8 161616 f2f4f8 161616 393939 7a6b2a 33b1ff', 0.65, '262626 ee5396 42be65 ffe97e 33b1ff be95ff 3ddbd9 dde1e6 525252 ff7eb6 42be65 ffe97e 33b1ff be95ff 3ddbd9 f2f4f8'],
  'Oxocarbon Light': [0, '161616 f2f4f8 161616 f2f4f8 d0d4dc e6c46a 0f62fe', 0.7, '161616 d02670 198038 8a6a00 0f62fe 8a3ffc 007d79 525252 6f6f6f ee5396 24a148 b28600 4589ff be95ff 08bdba 262626'],
}
const unpack = (name, [dark, own, pickStrength, ansi]) => {
  const [ink, base, cursor, cursorText, pick, match, link] = own.split(' ').map(number)
  return { name, isDark: !!dark, ink, base, cursor, cursorText, pick, pickStrength, match, link, accent: name.startsWith('Blood') ? cursor : link, ansi: ansi.split(' ').map(number), backdrop: '' }
}
export const THEMES = { Blood: BLOOD, ...Object.fromEntries(Object.entries(LIST).map(([name, t]) => [name, unpack(name, t)])) }
