/** Một luật trong rules.json. Xem README để biết cách viết `mau`. */
export interface Rule {
  id: string
  nhom: string
  mucNguon: number[]
  ten: string
  kieu: 'dinh-la-tinh' | 'day-moi-tinh'
  lyDo: string
  huongSua: string
  /** Mẫu chữ cần tìm. Luật dùng `phep` có thể không cần. */
  mau?: string[]
  /** Số lần (hoặc số câu liền, số chương) để bắt đầu tính. */
  nguong?: number
  /** Độ rộng cửa sổ trượt, tính bằng chữ. Mặc định 300. */
  cuaSo?: number
  /** Phép đếm đặc biệt, cài trong scan.ts. */
  phep?:
    | 'hai-cham'
    | 'gach-ngang'
    | 'cau-cut-lien'
    | 'do-dai-deu'
    | 'mo-dau-ten'
    | 'mo-dau-giong'
    | 'mo-dau-mau'
    | 'cau-hoi-lien'
    | 'nhieu-chuong'
  /** Tham số số học riêng của phép đếm. */
  muc?: number
  /** Chỉ xét N câu đầu hoặc N câu cuối chương. */
  dauChuong?: number
  cuoiChuong?: number
  /** Chỉ xét lời kể, bỏ qua lời thoại. */
  chiLoiKe?: boolean
}

export interface Group {
  id: string
  ten: string
}

export interface RuleBook {
  tuVung: Record<string, string[]>
  nhom: Group[]
  luat: Rule[]
}

export type ParaKind = 'p' | 'h' | 'sep'

/** Đoạn thô, trước khi tách chương. `heading` là cấp Heading trong .docx. */
export interface RawPara {
  text: string
  heading?: number
}

export interface Para {
  kind: ParaKind
  text: string
  /** Chỉ số câu đầu tiên và số câu của đoạn. */
  first: number
  count: number
}

export interface Sentence {
  para: number
  /** Vị trí trong Para.text. */
  start: number
  end: number
  words: number
  thoai: boolean
}

export interface Hit {
  /** Chỉ số câu trong chương. */
  sent: number
  /** Chỉ số luật trong rules.json. */
  rule: number
  /** Chữ gây dính, vị trí trong Para.text. Rỗng khi luật xét cả câu. */
  spans: [number, number][]
  /** Số lần đếm được, với luật tính theo ngưỡng. */
  dem?: number
}

export interface Chapter {
  title: string
  paras: Para[]
  sents: Sentence[]
  hits: Hit[]
}
