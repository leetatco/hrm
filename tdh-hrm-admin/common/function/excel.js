import FileSaver from "file-saver";
import * as XLSX from "xlsx";
class IExcel {
	constructor() {}

	//文件是否加密
	// 通过文件头判断加密
	isEncryptedByHeader(data) {
		// 标准加密文件头
		const encryptedHeaders = [
			// Office 2007+ 加密格式
			[0x50, 0x4B, 0x03, 0x04, 0x2D, 0x00, 0x08, 0x01],

			// 旧版 Excel 加密格式
			[0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]
		];

		// 检查是否匹配任一加密头
		return encryptedHeaders.some(header => {
			if (data.length < header.length) return false;
			for (let i = 0; i < header.length; i++) {
				if (data[i] !== header[i]) return false;
			}
			return true;
		});
	}

	// 通过错误信息判断加密
	isEncryptionError(error) {
		if (!error || !error.message) return false;

		const errorMsg = error.message.toLowerCase();
		const encryptionKeywords = [
			'password', 'encrypt', 'encrypted', 'crypt',
			'protected', 'security', 'agile', 'standard',
			'extensible', 'locked', 'permission'
		];

		return encryptionKeywords.some(keyword =>
			errorMsg.includes(keyword)
		);
	}

	// 解析工作簿
	parseWorkbook(workbook) {
		try {
			const firstSheetName = workbook.SheetNames[0];
			const worksheet = workbook.Sheets[firstSheetName];
			const jsonData = XLSX.utils.sheet_to_json(worksheet);

			if (jsonData.length === 0) {
				vk.toast("文件未包含有效数据", "warning");
				return;
			}

			// 处理数据...
			vk.toast(`成功导入 ${jsonData.length} 条数据`, "success");

		} catch (parseError) {
			vk.toast(`数据处理失败: ${parseError.message}`, "error");
		}
	}

	//将文件按照二进制进行读取
	readFile(file) {
		return new Promise((resolve) => {
			let reader = new FileReader();
			reader.readAsArrayBuffer(file);
			reader.onload = (e) => {
				resolve(e.target.result);
			}
		})
	}

	//导入excel  ------ 将二进制转json (file是文件流，typeObj是传给后端的表格字段，suc是成功的回调，err是错误的回调）		
	async importExcel(file, typeObj, suc, err) {
		const fail = (e) => {
			console.error("importExcel 失败:", e);
			if (typeof err === "function") err(e);
			else vk.alert(e?.message || "导入 Excel 失败", "数据解析失败", "确定");
		};

		// 统一去除回车、换行、空格、不间断空格、全角空格
		const normalizeKey = (str) => String(str ?? "").replace(/[\r\n\s\u00A0\u3000]+/g, "");

		try {
			const data = await this.readFile(file);
			const workbook = XLSX.read(data, {
				type: "array",
				cellText: false,
				cellHTML: false,
				raw: true
			});

			const worksheet = workbook.Sheets[workbook.SheetNames[0]];
			if (!worksheet || !worksheet["!ref"]) {
				return fail(new Error("Excel 工作表为空"));
			}

			const range = XLSX.utils.decode_range(worksheet["!ref"]);
			const headerRowIndex = range.s.r;

			// 建立 表头名 -> 列号 映射（同时自动忽略表头里的回车换行）
			const headerMap = {};
			for (let c = range.s.c; c <= range.e.c; c++) {
				const cell = worksheet[XLSX.utils.encode_cell({
					r: headerRowIndex,
					c
				})];
				if (!cell) continue;
				const rawHeader = (cell.v !== undefined && cell.v !== null) ? cell.v : cell.w;
				const headerText = normalizeKey(rawHeader);
				if (headerText) {
					headerMap[headerText] = c;
				}
			}

			const parseErrors = [];
			const arr = [];

			// 从表头下一行开始逐行读取
			for (let r = headerRowIndex + 1; r <= range.e.r; r++) {
				const obj = {};
				let hasAnyValue = false;

				for (const key in typeObj) {
					const cfg = typeObj[key];
					const text = cfg.text || cfg.title;
					const type = cfg.type;

					const colIdx = headerMap[normalizeKey(text)];
					if (colIdx === undefined) {
						obj[key] = "";
						continue;
					}

					const cell = worksheet[XLSX.utils.encode_cell({
						r,
						c: colIdx
					})];

					// 空单元格
					if (!cell || cell.t === "z") {
						obj[key] = "";
						continue;
					}

					// Excel 错误值，如 #N/A、#VALUE!
					if (cell.t === "e") {
						parseErrors.push(
							`第 ${r + 1} 行「${text}」列是 Excel 错误值 "${cell.w || cell.v}"`
						);
						obj[key] = "";
						continue;
					}

					// ✅ 关键：只读 cell.v / cell.w，完全忽略 cell.c（批注）
					let raw = (cell.v !== undefined && cell.v !== null) ? cell.v : cell.w;
					if (raw && typeof raw === "object") {
						raw = cell.w ?? "";
					}

					if (vk.pubfn.isNull(raw)) {
						obj[key] = "";
						continue;
					}

					if (type === "text") {
						obj[key] = String(raw).trim();
						hasAnyValue = true;
					} else if (type === "number") {
						try {
							const cleanedRaw = typeof raw === "string" ?
								raw.replace(/[\r\n\s\u00A0\u3000]+/g, "") :
								raw;
							obj[key] = this.toExcelSerial(cleanedRaw);
							hasAnyValue = true;
						} catch (e) {
							parseErrors.push(
								`第 ${r + 1} 行「${text}」列的值 "${raw}" 格式不正确（应为数字或日期）`
							);
							obj[key] = "";
						}
					} else {
						obj[key] = raw;
						hasAnyValue = true;
					}
				}

				// 跳过完全空白的行（整行没有任何有效数据）
				if (hasAnyValue) {
					arr.push(obj);
				}
			}

			// ✅ 只要采集到任何错误，就阻断，绝不调用 suc
			if (parseErrors.length > 0) {
				const showMsg = parseErrors.slice(0, 10).join("\n");
				const more = parseErrors.length > 10 ?
					`\n...还有 ${parseErrors.length - 10} 条错误` :
					"";
				return fail(
					new Error(`Excel 共发现 ${parseErrors.length} 处格式错误，已取消导入：\n${showMsg}${more}`)
				);
			}

			if (arr.length === 0) {
				return fail(new Error("Excel 中未包含有效数据"));
			}

			console.log("excel转换后数据:", arr);
			return await suc(arr);

		} catch (e) {
			return fail(e);
		}
	}
	//导出excel --------
	exportExcel(fileName, sheetName, tableData) {
		var xlsxParam = {
			raw: true
		}; //转换成excel时，使用原始的格式
		let workSheet = XLSX.utils.json_to_sheet(tableData, xlsxParam);
		let bookNew = XLSX.utils.book_new();
		XLSX.utils.book_append_sheet(bookNew, workSheet, sheetName); // 工作簿名称
		var wbout = XLSX.write(bookNew, {
			bookType: "xlsx",
			bookSST: true,
			type: "array",
		});
		try {
			FileSaver.saveAs(
				new Blob([wbout], {
					type: "application/octet-stream"
				}),
				fileName + ".xlsx"
			);
		} catch (e) {
			if (typeof console !== "undefined") {
				console.log(e, wbout);
			}
		}
		return wbout;
	}

	toExcelSerial(dateStr) {
		if (typeof dateStr === "number") {
			if (!Number.isFinite(dateStr)) throw new TypeError("数字不合法");
			return dateStr;
		}

		if (typeof dateStr !== "string") {
			throw new TypeError("请输入字符串或数字格式的日期/序列号");
		}

		const raw = dateStr.replace(/[\r\n\s\u00A0\u3000]+/g, "");

		if (raw === "") {
			throw new RangeError(`日期格式不合法: ${dateStr}`);
		}

		if (/^-?\d+(\.\d+)?$/.test(raw)) {
			return Number(raw);
		}

		const parts = raw
			.replace(/\//g, "-")
			.split("-")
			.filter(Boolean)
			.map(Number);

		if (parts.length !== 3 || parts.some(Number.isNaN)) {
			throw new RangeError(`日期格式不合法: ${dateStr}`);
		}

		const [y, m, d] = parts;
		if (m < 1 || m > 12 || d < 1 || d > 31) {
			throw new RangeError(`日期数值越界: ${dateStr}`);
		}

		const base = Date.UTC(1899, 11, 30);
		const target = Date.UTC(y, m - 1, d);
		return Math.round((target - base) / 86400000);
	}
}
export function initExcel() {
	return new IExcel();
}