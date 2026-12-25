# A Lab

Web soi dấu hiệu văn AI trong truyện tiếng Việt. Trang tĩnh, quét hoàn toàn trong trình duyệt.

```bash
npm install
npm run dev      # chạy thử
npm test         # 80+ test, gồm bảng nghiệm thu trong brief
npm run build    # ra một file duy nhất: dist/index.html
```

`dist/index.html` mở thẳng từ ổ đĩa được, hoặc đặt lên máy chủ tĩnh nào cũng chạy. Thẻ Content-Security-Policy trong trang chặn mọi kết nối ra ngoài, kể cả khi sau này có mã lỡ gọi mạng.

Mỗi lần `main` thay đổi, GitHub Actions chạy test, build rồi đăng lên https://nguyenhoangviet666.github.io/a-lab/. Test hỏng thì không đăng. Repo cần bật Pages một lần ở Settings, Pages, Source chọn GitHub Actions.

## Cấu trúc

| Chỗ | Việc |
| --- | --- |
| `src/rules/rules.json` | Bộ luật, nhóm, ngưỡng, danh sách từ. Sửa ở đây, không cần đụng mã |
| `src/engine/split.ts` | Tách chương, tách câu |
| `src/engine/scan.ts` | Quét luật, cửa sổ trượt, ngoại lệ dấu câu |
| `src/engine/docx.ts` | Đọc .docx |
| `src/engine/tally.ts` | Tính % |
| `src/ui/` | Giao diện |
| `tools/do-luat.ts` | Đo tần suất từng luật trên nhiều file, dùng khi chỉnh ngưỡng |

## Thêm hoặc sửa luật

Mỗi luật có các trường như trong brief, cộng với:

- `mau`: danh sách mẫu chữ, viết thường, theo cú pháp biểu thức chính quy rút gọn.
  - Dấu cách khớp mọi khoảng trắng.
  - `~` là một đoạn 1 đến 80 ký tự trong cùng một vế, không vượt qua dấu chấm, chấm phẩy hay hai chấm.
  - `<chu>` là một chữ, `<het>` là chỗ hết câu, `<dongTuNoi>` lấy từ `tuVung`.
  - Ranh giới từ được thêm tự động. Kiểu bỏ dấu “hoà” và “hòa” khớp nhau.
  - Không dùng lớp ký tự viết hoa như `\S`, vì mẫu được đổi sang chữ thường.
- `nguong`, `cuaSo`: với `day-moi-tinh`, dính khi có từ `nguong` lần trong `cuaSo` chữ (cửa sổ trượt).
- `phep`: phép đếm đặc biệt cài sẵn trong `scan.ts`, như câu cụt liền nhau.
- `dauChuong`, `cuoiChuong`: chỉ xét N câu đầu hoặc cuối chương.
- `chiLoiKe`: bỏ qua lời thoại.

Sau khi sửa, chạy `npm test`, rồi đo trên truyện thật:

```bash
npm run do-luat -- duong-dan/*.txt
npm run do-luat -- --luat=cau-cut duong-dan/*.txt   # xem câu mẫu của một luật
```

## Khác với brief

- Nhóm Nhịp câu, chuỗi câu hỏi và ngoặc kép nhấn từ chỉ xét lời kể.
- “Thay vì” (51), “xét cho cùng”, “sau tất cả” (76, 77) chuyển sang dày mới tính.
- Ba chấm tính từ 6 lần trong 300 chữ, brief là 4.
- Gạch ngang ngăn lời thoại với lời dẫn (“– Về à? – Mẹ hỏi.”) và khoảng năm (1990–1995) không tính.
- “Anh bảo: Đi đi.” không có ngoặc vẫn được coi là hai chấm dẫn thoại.
- Bỏ qua một câu trong cụm vượt ngưỡng thì các câu còn lại vẫn dính.
- Có thể bỏ chọn từng nhóm để tính lại %.

## Đã thử trên truyện người viết

59 truyện ngắn Nam Cao, khoảng 21.000 câu, dính 14 đến 15%. Phần lớn là dấu câu (ba chấm, hai chấm, chấm phẩy). Riêng nhóm Khuôn câu chỉ 0,2%, Câu dịch 0,1%. Đây là văn thập niên 1940 của một tác giả, cần thử thêm trên truyện hiện đại.
