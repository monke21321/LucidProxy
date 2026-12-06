import { defineQuestions } from '@/lib/game/define';

export const tech = defineQuestions('tech', [
  {
    id: 'tech-languages',
    prompt: 'Name a programming language',
    obvious: `Python; JavaScript|JS; Java; C++|CPP; C`,
    offbeat: `C#|C sharp|Csharp; Ruby; Go|Golang; Rust; Swift; Kotlin; PHP; TypeScript|TS; SQL; R; Perl;
      Scratch; Visual Basic|VB; BASIC`,
    obscure: `MATLAB; Scala; Haskell; Lua; Dart; Julia; Elixir; Erlang; Clojure; F#|F sharp; OCaml; Lisp|Common Lisp;
      Scheme; Racket; Prolog; Fortran; COBOL; Pascal; Delphi; Ada; Assembly|Assembler|ASM; Objective-C|ObjC;
      Groovy; Elm; Zig; Bash|Shell; PowerShell; Solidity; Smalltalk; Logo; Crystal; Nim; ActionScript;
      CoffeeScript; VBA`,
    oddball: `APL; Forth; Haxe; Raku|Perl 6; D; Tcl; Awk; ALGOL|Algol 60|Algol 68; Simula; Modula-2|Modula;
      Oberon; Eiffel; Idris; Agda; Lean; Mojo; Gleam; V|Vlang; Carbon; Odin; Hack; PureScript; ReasonML|Reason;
      ABAP; RPG; PL/I|PLI; SAS; VHDL; Verilog; Malbolge; Befunge; Whitespace; Brainfuck; LOLCODE; Chapel;
      Pony; Factor; J; K; Q; Io; Self; Rexx; Snobol; Icon; ML|Standard ML|SML; Miranda; Clean; Curry; Mercury;
      Red; Rebol; Pike; Boo; Fantom; Ceylon; Vala; Genie; Wren; Janet; Fennel; Hy; Unison; Roc; Koka`,
    traps: {
      'HTML|CSS|XML|JSON|YAML|Markdown': 'A markup or data format — not a programming language.',
      'React|Django|Node|Node.js|Angular|Vue|Rails|Flutter|jQuery|Spring': "That's a framework or runtime, not a language.",
    },
  },
  {
    id: 'tech-browsers',
    prompt: 'Name a web browser, past or present',
    obvious: `Google Chrome|Chrome; Firefox|Mozilla Firefox; Safari; Microsoft Edge|Edge; Internet Explorer|IE`,
    offbeat: `Opera; Brave; Netscape|Netscape Navigator; Tor|Tor Browser; Vivaldi; Chromium; Samsung Internet;
      DuckDuckGo|DuckDuckGo browser`,
    obscure: `Arc; Mosaic|NCSA Mosaic; Lynx; Konqueror; SeaMonkey; UC Browser; Yandex Browser|Yandex;
      Opera GX; Pale Moon; Waterfox; Maxthon; Silk|Amazon Silk; Puffin; Orion; Zen; Ladybird; Mullvad Browser;
      Opera Mini; Dolphin; Kiwi Browser|Kiwi`,
    oddball: `WorldWideWeb|Nexus; Midori; Epiphany|GNOME Web; Dillo; Camino; Flock; Sleipnir; Links; ELinks; w3m;
      Mozilla Suite; Galeon; K-Meleon; Avant; Lunascape; OmniWeb; iCab; Cyberdog; HotJava; Arena; Amaya;
      Erwise; ViolaWWW; Cello; MidasWWW; NetSurf; Qutebrowser; Min; Floorp; LibreWolf; Iceweasel; Beaker;
      Sidekick; SRWare Iron|Iron; Comodo Dragon; Cốc Cốc|Coc Coc; QQ Browser; Sogou Explorer|Sogou; 360 Browser`,
    traps: {
      'Google|Bing|Yahoo|Ask Jeeves': "That's a search engine, not a browser.",
      'Windows|macOS|Linux|Android|iOS': "That's an operating system.",
    },
  },
  {
    id: 'tech-keyboard-keys',
    prompt: "Name a keyboard key that isn't a letter or a number",
    obvious: `Enter|Return; Space|Spacebar|Space bar; Shift; Backspace; Delete|Del; Tab; Caps Lock|Caps;
      Control|Ctrl; Alt; Escape|Esc`,
    offbeat: `Windows key|Windows|Win|Start; Command|Cmd; Option; Fn|Function; Arrow keys|Arrow|Up|Down|Left|Right;
      Home; End; Page Up|PgUp; Page Down|PgDn; Insert|Ins; Print Screen|PrtSc|PrtScn;
      Function keys|F1|F2|F3|F4|F5|F6|F7|F8|F9|F10|F11|F12; Num Lock|Numlock`,
    obscure: `Scroll Lock; Pause|Break|Pause Break; Menu|Context menu|Application; AltGr|Alt Gr; SysRq|System request;
      Power; Eject; Mute|Volume|Volume up|Volume down; Play|Play pause; Brightness; Comma; Period|Full stop;
      Slash; Backslash; Semicolon; Apostrophe|Quote; Hyphen|Minus|Dash; Equals; Plus; Tilde|Backtick|Grave;
      Bracket|Square bracket|Brackets`,
    oddball: `Hyper; Super; Compose; Meta; Help; Clear; Copilot; Globe; F13; F24; Kana; Eisu; Henkan; Muhenkan;
      Hiragana|Katakana; Hangul|Han/Yeong; Hanja; Launchpad; Mission Control; Dictation; Emoji; Calculator;
      Sleep; Wake; Search`,
    stripWords: ['key'],
    traps: {
      'Any|Any key': "There's no 'any' key. We checked.",
    },
  },
  {
    id: 'tech-file-extensions',
    prompt: 'Name a file extension',
    hint: 'With or without the dot — e.g. ".txt".',
    obvious: `txt; pdf; jpg|jpeg; png; doc|docx; mp3; mp4; exe; zip`,
    offbeat: `gif; html|htm; csv; xls|xlsx; ppt|pptx; js; py; css; json; xml; wav; mov; avi; svg; bmp; rar; iso;
      dmg; apk; md; sql; psd; webp; heic; rtf; log; bat; sh; java; c; cpp`,
    obscure: `mkv; tiff|tif; 7z; tar; gz|tgz; jar; class; rb; php; go; rs; ts; tsx; jsx; yaml|yml; toml; ini; cfg;
      db; sqlite; ai; eps; ttf; otf; woff|woff2; ico; flac; ogg; aac; m4a; webm; epub; mobi; odt; ods; odp;
      key; pages; numbers; torrent; bak; tmp; dll; sys; msi; deb; rpm; swift; kt; lua; pl; r; tex; ipynb;
      wasm; h; hpp; cs; vb; ps1; dart; scss; sass; less; vue; svelte; lock; env; gitignore; dockerfile; mid|midi`,
    oddball: `bib; vcf; ics; eml; msg; pst; ost; mbox; nfo; cue; bin; img; vmdk; vdi; ova; qcow2; dsk; rom; sav; nes;
      gba; xcf; kra; blend; obj; fbx; stl; gltf|glb; dwg; dxf; skp; 3ds; max; ma; mb; usd|usdz; hdr; exr; dds;
      tga; pcx; raw; cr2; nef; arw; dng; aiff; opus; amr; wma; wmv; flv; swf; vob; m3u|m3u8; pls; srt; vtt;
      ass; sub; plist; reg; inf; lnk; url; desktop; service; conf; jsonl; ndjson; parquet; avro; orc; feather;
      hdf5|h5; npy; npz; pkl|pickle; pt; onnx; safetensors; ckpt; mat; dta; sas7bdat; rds; rdata; sps;
      fits; dcm; nii; xyz; pdb; gpx; kml; kmz; shp; geojson; asc; ps; dvi; chm; djvu; xps; oxps; azw|azw3;
      cbr; cbz; fb2; lit`,
    traps: {
      'File|Folder|Document': 'We need the bit after the dot!',
    },
  },
]);
