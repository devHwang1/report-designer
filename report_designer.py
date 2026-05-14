import tkinter as tk
from tkinter import filedialog, messagebox, ttk
from PIL import Image, ImageDraw, ImageFont, ImageTk
import math
import os

class ReportMarkerApp:
    def __init__(self, root):
        self.root = root
        self.root.title("Amaranth 10 - AI 출력물 설계 연동용")
        self.root.geometry("1400x800")
        
        # Amaranth 10 Color Palette
        bg_main = "#f0f4f8"       # 메인 배경 (연한 블루그레이)
        bg_header = "#1b2444"     # 헤더 (다크 네이비)
        bg_card = "#ffffff"       # 카드/패널 (화이트)
        color_text = "#333333"    # 기본 텍스트
        color_text_light = "#757575"
        btn_primary = "#4a62ff"   # 강조 버튼 (블루)
        btn_secondary = "#2d3a66" # 헤더 내 서브 버튼 (어두운 블루톤)
        btn_save = "#7e57c2"      # 저장 버튼 (퍼플/보라톤)
        
        self.root.configure(bg=bg_main)
        
        self.style = ttk.Style()
        if 'clam' in self.style.theme_names():
            self.style.theme_use('clam')
            
        self.style.configure("Treeview", font=("Malgun Gothic", 10), rowheight=28, background=bg_card, fieldbackground=bg_card, borderwidth=0)
        self.style.configure("Treeview.Heading", font=("Malgun Gothic", 10, "bold"), background="#eef1f6", foreground="#333333", borderwidth=0)
        self.style.map("Treeview", background=[('selected', '#e8f0fe')], foreground=[('selected', '#1a73e8')])

        self.img_path = None
        self.img = None
        self.tk_img = None
        self.points = []
        self.dragged_item = None
        
        # --- 헤더 영역 (다크 네이비) ---
        self.header_frame = tk.Frame(self.root, bg=bg_header, pady=12, padx=20)
        self.header_frame.pack(fill=tk.X)
        
        # 아마란스 10 스타일 로고 느낌 텍스트
        tk.Label(self.header_frame, text="Amaranth 10", font=("Arial", 16, "bold"), bg=bg_header, fg="#ffffff").pack(side=tk.LEFT, padx=(0, 20))
        tk.Label(self.header_frame, text="|  AI Report Designer", font=("Malgun Gothic", 12), bg=bg_header, fg="#8e9bbd").pack(side=tk.LEFT)
        
        def create_hdr_btn(parent, text, command, bg, fg, width):
            return tk.Button(parent, text=text, command=command, bg=bg, fg=fg, 
                            activebackground="#3f51b5", activeforeground="white",
                            relief="flat", font=("Malgun Gothic", 10, "bold"), width=width, cursor="hand2", borderwidth=0, pady=5)
            
        btn_save = create_hdr_btn(self.header_frame, "✨ 완성 이미지 저장", self.export_design, btn_save, "white", 18)
        btn_save.pack(side=tk.RIGHT)
        
        btn_reset = create_hdr_btn(self.header_frame, "초기화", self.reset_all, btn_secondary, "white", 8)
        btn_reset.pack(side=tk.RIGHT, padx=5)
        
        btn_undo = create_hdr_btn(self.header_frame, "실행 취소", self.undo, btn_secondary, "white", 10)
        btn_undo.pack(side=tk.RIGHT, padx=5)
        
        btn_open = create_hdr_btn(self.header_frame, "📂 이미지 불러오기", self.open_image, btn_primary, "white", 16)
        btn_open.pack(side=tk.RIGHT, padx=15)
        
        # --- 옵션 바 (화이트 카드 패널 스타일) ---
        self.opt_wrapper = tk.Frame(self.root, bg=bg_main, pady=15, padx=20)
        self.opt_wrapper.pack(fill=tk.X)
        
        self.opt_frame = tk.Frame(self.opt_wrapper, bg=bg_card, pady=10, padx=20, highlightthickness=1, highlightbackground="#e1e4e8")
        self.opt_frame.pack(fill=tk.X)

        self.marker_radius = tk.IntVar(value=15)
        tk.Label(self.opt_frame, text="마커 크기", bg=bg_card, fg=color_text, font=("Malgun Gothic", 10, "bold")).pack(side=tk.LEFT, padx=(0, 10))
        ttk.Scale(self.opt_frame, from_=8, to=40, orient=tk.HORIZONTAL, variable=self.marker_radius, command=lambda v: self.redraw_canvas(), length=150).pack(side=tk.LEFT)

        self.marker_color = tk.StringVar(value="red")
        tk.Label(self.opt_frame, text="색상", bg=bg_card, fg=color_text, font=("Malgun Gothic", 10, "bold")).pack(side=tk.LEFT, padx=(30, 10))
        colors = [("빨강", "red"), ("파랑", "blue"), ("초록", "green"), ("보라", "purple"), ("검정", "black")]
        self.color_cb = ttk.Combobox(self.opt_frame, values=[c[0] for c in colors], state="readonly", width=8, font=("Malgun Gothic", 10))
        self.color_cb.current(0)
        self.color_cb.pack(side=tk.LEFT)
        self.color_cb.bind("<<ComboboxSelected>>", lambda e: self.update_color(colors))

        self.start_no = tk.IntVar(value=1)
        tk.Label(self.opt_frame, text="시작 번호", bg=bg_card, fg=color_text, font=("Malgun Gothic", 10, "bold")).pack(side=tk.LEFT, padx=(30, 10))
        ttk.Spinbox(self.opt_frame, from_=1, to=999, textvariable=self.start_no, width=6, font=("Malgun Gothic", 10)).pack(side=tk.LEFT)
        
        info_text = "💡 좌클릭: 추가/이동  |  우클릭: 삭제"
        tk.Label(self.opt_frame, text=info_text, bg=bg_card, fg="#4a62ff", font=("Malgun Gothic", 10, "bold")).pack(side=tk.RIGHT)

        # --- 메인 영역 분할 ---
        self.main_frame = tk.Frame(self.root, bg=bg_main)
        self.main_frame.pack(fill=tk.BOTH, expand=True, padx=20, pady=(0, 20))

        # 우측 속성 패널 (화이트 카드 스타일)
        self.panel_frame = tk.Frame(self.main_frame, width=400, bg=bg_card, padx=20, pady=20, highlightbackground="#e1e4e8", highlightthickness=1)
        self.panel_frame.pack(side=tk.RIGHT, fill=tk.Y)
        self.panel_frame.pack_propagate(False)
        
        tk.Label(self.panel_frame, text="📝 마커 세부 정보", font=("Malgun Gothic", 13, "bold"), bg=bg_card, fg=color_text).pack(pady=(0, 15), anchor="w")
        
        # 하단 입력 폼 영역
        self.edit_frame = tk.Frame(self.panel_frame, bg=bg_card, pady=15)
        self.edit_frame.pack(side=tk.BOTTOM, fill=tk.X)
        
        tk.Label(self.edit_frame, text="수정할 내용 입력", font=("Malgun Gothic", 10, "bold"), fg=color_text_light, bg=bg_card).pack(anchor="w", pady=(0, 8))

        # 고정문구 체크박스
        fixed_row = tk.Frame(self.edit_frame, bg=bg_card)
        fixed_row.pack(fill=tk.X, pady=(0, 8))
        self.is_fixed_text = tk.BooleanVar(value=False)
        self.fixed_check = tk.Checkbutton(
            fixed_row, text="고정문구", variable=self.is_fixed_text,
            bg=bg_card, fg="#e65100", font=("Malgun Gothic", 10, "bold"),
            activebackground=bg_card, activeforeground="#e65100",
            selectcolor="#fff3e0", cursor="hand2",
            command=self.on_fixed_text_toggle
        )
        self.fixed_check.pack(side=tk.LEFT)
        tk.Label(fixed_row, text="체크 시 설명란 자동 입력",
                 bg=bg_card, fg="#9aa0a6", font=("Malgun Gothic", 9)).pack(side=tk.LEFT, padx=(8, 0))

        input_frame = tk.Frame(self.edit_frame, bg=bg_card)
        input_frame.pack(fill=tk.X)
        
        self.note_var = tk.StringVar()
        self.note_entry = ttk.Entry(input_frame, textvariable=self.note_var, font=("Malgun Gothic", 11))
        self.note_entry.pack(side=tk.LEFT, fill=tk.X, expand=True, padx=(0, 8))
        self.note_entry.bind("<Return>", self.save_note)
        
        def create_action_btn(parent, text, command):
            return tk.Button(parent, text=text, command=command, bg="#eef1f6", fg="#333333", 
                            activebackground="#e1e4e8", activeforeground="black",
                            relief="flat", font=("Malgun Gothic", 10, "bold"), width=6, cursor="hand2", pady=3)
                            
        btn_apply = create_action_btn(input_frame, "적용", self.save_note)
        btn_apply.pack(side=tk.RIGHT)
        
        tk.Label(self.edit_frame, text="※ 리스트 항목을 선택 후 내용을 수정하세요.", fg="#9aa0a6", bg=bg_card, font=("Malgun Gothic", 9)).pack(anchor="w", pady=(8, 0))

        # Treeview 패널
        tree_frame = tk.Frame(self.panel_frame, bg=bg_card)
        tree_frame.pack(side=tk.TOP, fill=tk.BOTH, expand=True)
        
        columns = ("no", "note")
        self.tree = ttk.Treeview(tree_frame, columns=columns, show="headings")
        self.tree.heading("no", text="No")
        self.tree.heading("note", text="설명 및 고정문구")
        self.tree.column("no", width=60, anchor=tk.CENTER)
        self.tree.column("note", width=280)
        
        tree_scroll = ttk.Scrollbar(tree_frame, orient="vertical", command=self.tree.yview)
        self.tree.configure(yscrollcommand=tree_scroll.set)
        self.tree.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        tree_scroll.pack(side=tk.RIGHT, fill=tk.Y)
        
        self.tree.bind("<<TreeviewSelect>>", self.on_tree_select)
        
        # 좌측 캔버스 (화이트 카드 스타일)
        self.canvas_frame = tk.Frame(self.main_frame, bg=bg_card, highlightbackground="#e1e4e8", highlightthickness=1)
        self.canvas_frame.pack(side=tk.LEFT, fill=tk.BOTH, expand=True, padx=(0, 20))
        
        self.canvas_vbar = ttk.Scrollbar(self.canvas_frame, orient=tk.VERTICAL)
        self.canvas_vbar.pack(side=tk.RIGHT, fill=tk.Y)
        self.canvas_hbar = ttk.Scrollbar(self.canvas_frame, orient=tk.HORIZONTAL)
        self.canvas_hbar.pack(side=tk.BOTTOM, fill=tk.X)
        
        self.canvas = tk.Canvas(self.canvas_frame, bg="#fafafa", bd=0, highlightthickness=0, xscrollcommand=self.canvas_hbar.set, yscrollcommand=self.canvas_vbar.set)
        self.canvas.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        self.canvas_hbar.config(command=self.canvas.xview)
        self.canvas_vbar.config(command=self.canvas.yview)
        
        # 이벤트 바인딩
        self.canvas.bind("<ButtonPress-1>", self.on_press)
        self.canvas.bind("<B1-Motion>", self.on_drag)

        self.canvas.bind("<ButtonRelease-1>", self.on_release)
        self.canvas.bind("<Button-3>", self.on_right_click)

    def update_color(self, colors):
        idx = self.color_cb.current()
        self.marker_color.set(colors[idx][1])

    def open_image(self):
        file_path = filedialog.askopenfilename(filetypes=[("Image Files", "*.png *.jpg *.jpeg *.bmp")])
        if file_path:
            self.img_path = file_path
            self.img = Image.open(self.img_path).convert("RGBA")
            self.tk_img = ImageTk.PhotoImage(self.img)
            self.canvas.config(scrollregion=(0, 0, self.img.width, self.img.height))
            self.canvas.create_image(0, 0, anchor="nw", image=self.tk_img)
            self.reset_all(keep_image=True)

    def redraw_canvas(self):
        self.canvas.delete("all")
        if self.tk_img:
            self.canvas.create_image(0, 0, anchor="nw", image=self.tk_img)
            r = self.marker_radius.get()
            font_size = max(8, int(r * 0.9))
            for pt in self.points:
                no, x, y, c = pt["no"], pt["x"], pt["y"], pt.get("color", "red")
                self.canvas.create_oval(x - r, y - r, x + r, y + r, fill=c, outline="white", width=2)
                self.canvas.create_text(x, y, text=str(no), fill="white", font=("Arial", font_size, "bold"))

    def update_tree(self):
        for item in self.tree.get_children():
            self.tree.delete(item)
        for pt in sorted(self.points, key=lambda x: x["no"]):
            self.tree.insert("", "end", iid=str(pt["no"]), values=(pt["no"], pt.get("note", "")))

    def on_tree_select(self, event):
        selected = self.tree.selection()
        if selected:
            no = int(selected[0])
            for pt in self.points:
                if pt["no"] == no:
                    note = pt.get("note", "")
                    if note == "고정문구":
                        # 태그만 있는 경우
                        self.is_fixed_text.set(True)
                        self.note_var.set("")
                    elif note.startswith("고정문구 / "):
                        # 태그 + 추가설명
                        self.is_fixed_text.set(True)
                        self.note_var.set(note[len("고정문구 / "):])
                    else:
                        # 일반 설명만
                        self.is_fixed_text.set(False)
                        self.note_var.set(note)
                    break

    def save_note(self, event=None):
        selected = self.tree.selection()
        if selected:
            no = int(selected[0])
            extra = self.note_var.get().strip()
            if self.is_fixed_text.get():
                # 태그 + 추가설명 조합
                new_note = "고정문구 / " + extra if extra else "고정문구"
            else:
                new_note = extra
            for pt in self.points:
                if pt["no"] == no:
                    pt["note"] = new_note
                    break
            self.update_tree()
            self.tree.selection_set(str(no))

    def on_fixed_text_toggle(self):
        # 체크 상태 변경 후 즉시 tree 갱신
        self.save_note()
        self.note_entry.focus()

    def get_clicked_marker(self, x, y):
        r = self.marker_radius.get()
        for i, pt in enumerate(reversed(self.points)):
            px, py = pt["x"], pt["y"]
            if math.hypot(px - x, py - y) <= r:
                return len(self.points) - 1 - i
        return None

    def on_press(self, event):
        if not self.img: return
        x = int(self.canvas.canvasx(event.x))
        y = int(self.canvas.canvasy(event.y))
        
        idx = self.get_clicked_marker(x, y)
        if idx is not None:
            self.dragged_item = idx
            no = self.points[idx]["no"]
            if self.tree.exists(str(no)):
                self.tree.selection_set(str(no))
                self.tree.see(str(no))
        else:
            no = self.start_no.get()
            self.points.append({"no": no, "x": x, "y": y, "color": self.marker_color.get(), "note": ""})
            self.start_no.set(no + 1)
            self.update_tree()
            self.redraw_canvas()
            # 새 항목 선택
            self.tree.selection_set(str(no))
            self.tree.see(str(no))
            self.note_entry.focus()

    def on_drag(self, event):
        if self.dragged_item is not None:
            x = int(self.canvas.canvasx(event.x))
            y = int(self.canvas.canvasy(event.y))
            self.points[self.dragged_item]["x"] = x
            self.points[self.dragged_item]["y"] = y
            self.redraw_canvas()

    def on_release(self, event):
        self.dragged_item = None

    def on_right_click(self, event):
        if not self.img: return
        x = int(self.canvas.canvasx(event.x))
        y = int(self.canvas.canvasy(event.y))
        
        idx = self.get_clicked_marker(x, y)
        if idx is not None:
            deleted_no = self.points[idx]["no"]
            del self.points[idx]
            
            for pt in self.points:
                if pt["no"] > deleted_no:
                    pt["no"] -= 1
                    
            max_no = max([pt["no"] for pt in self.points]) if self.points else 0
            self.start_no.set(max_no + 1)
            
            self.update_tree()
            self.redraw_canvas()
            self.note_var.set("")

    def undo(self):
        if self.points:
            popped = self.points.pop()
            self.start_no.set(popped["no"])
            self.update_tree()
            self.redraw_canvas()
            self.note_var.set("")

    def reset_all(self, keep_image=False):
        self.points.clear()
        self.start_no.set(1)
        self.note_var.set("")
        self.update_tree()
        if not keep_image:
            self.img = None
            self.canvas.delete("all")
        else:
            self.redraw_canvas()

    def export_design(self):
        if not self.img or not self.points:
            messagebox.showwarning("경고", "마커가 하나도 없습니다.")
            return
            
        out_img = Image.new("RGBA", self.img.size)
        out_img.paste(self.img, (0, 0))
        draw = ImageDraw.Draw(out_img)
        
        r = self.marker_radius.get()
        font_size = max(10, int(r * 1.1))
        try:
            font = ImageFont.truetype("arialbd.ttf", font_size)
        except:
            font = ImageFont.load_default()
            
        for pt in self.points:
            no, cx, cy, c = pt["no"], pt["x"], pt["y"], pt.get("color", "red")
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c, outline="white", width=2)
            
            text_str = str(no)
            if hasattr(font, 'getbbox'):
                bbox = font.getbbox(text_str)
                text_w = bbox[2] - bbox[0]
                text_h = bbox[3] - bbox[1]
            elif hasattr(font, 'getsize'):
                text_w, text_h = font.getsize(text_str)
            else:
                text_w, text_h = 10, 10
                
            text_x = cx - (text_w / 2)
            text_y = cy - (text_h / 2) - (r * 0.15)
            draw.text((text_x, text_y), text_str, fill="white", font=font)
            
        # 1. 이미지 저장
        save_img_path = "출력물양식_넘버링완성.png"
        out_img.convert("RGB").save(save_img_path)
        
        # 2. 텍스트 파일 저장
        save_txt_path = "출력물양식_마커설명.txt"
        with open(save_txt_path, "w", encoding="utf-8") as f:
            if self.points:
                numbers = sorted([pt["no"] for pt in self.points])
                min_no = min(numbers)
                max_no = max(numbers)
                count = len(numbers)
                f.write("[마커 기본 정보]\n")
                f.write(f"- 총 마커 개수: {count}개\n")
                f.write(f"- 마커 번호 범위: {min_no}번 ~ {max_no}번\n")
                f.write(f"- 등록된 번호 목록: {', '.join(map(str, numbers))}\n\n")
                
                f.write("[번호별 설명 / 고정문구]\n")
                for pt in sorted(self.points, key=lambda x: x["no"]):
                    no = pt["no"]
                    note = pt.get("note", "")
                    if note.strip():
                        f.write(f"{no} : {note}\n")
        
        msg = f"완료되었습니다!\n\n1. 이미지: '{save_img_path}'\n2. 설명파일: '{save_txt_path}'\n\nAI에게 두 파일을 함께 업로드해주세요."
        messagebox.showinfo("완성", msg)

if __name__ == "__main__":
    root = tk.Tk()
    app = ReportMarkerApp(root)
    root.mainloop()
