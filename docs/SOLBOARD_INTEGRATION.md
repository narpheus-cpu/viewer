# SOLBoard integration (web)
- Existing reader is the host. Normal mode retains its original single/spread page layout, appearance, book storage, and reading position.
- In the reader, open **판서** and register a SOLBoard JSON for the currently open TXT. Use **판서** to toggle the PC split pane, or switch between text and board on phone-sized screens. The panel's **관리** and reader settings' **판서 JSON 관리** open the same controls; existing V1/V2/V3 files are supported. V3 validates subsection coverage and chapter summaries against the exact TXT. A mismatching file is rejected before replacing the old data.
- The board database is separate (ebookViewerSOLBoardV1, keyed by existing book ID). Deleting a board does not delete the book/reading history. Original imported JSON can be exported again.
- Concept graph uses the SOLBoard V0.20 layered graph layout, edge labels, zoom/pan and node selection/notes. Node placement is saved. On desktop drag the separator to change the split; the existing reader reflows around the logical text anchor.
- Number markers are attached to text coordinates, not page numbers. Summary markers use the validated chapter's ending. The board selector and source button support bidirectional navigation. On phones, close the board to see the text; markers remain accessible.
- The SOLBoard B-plan prompt is provided unchanged. It expects TXT with standalone bracketed chapter titles; EPUB files with incompatible source structure are not silently matched.
- Offline service worker includes the three module files. Android asset staging includes the modules so existing packaging does not omit dependencies; no APK is built or published by this branch.
- Tests: `node tests/solboard-core.cjs`; `npm run test:solboard` (requires Playwright Chromium). The dedicated branch CI also runs reader and chapter-spread regressions. Main/GitHub Pages is deliberately unchanged until the integration is verified.

### 판서 디자인

설정 → 꾸미기 → 판서 디자인에서 네 가지 색 조합, 요소별 HEX 색상, 질감 및 사용자 배경, 개념 카드의 크기·테두리·여백, 관계선, 글꼴과 크기를 조정할 수 있다. 실제 판서와 미리보기에 즉시 반영된다. 설정은 브라우저 전체에 적용되며 본문 꾸미기와 독립적으로 저장된다. 판서 전용 기본값 복원은 본문 설정이나 책별 판서 JSON을 삭제하지 않는다.
