<template>
	<view class="page-body">
		<!-- 页面内容开始 -->

		<!-- 表格搜索组件开始 -->
		<vk-data-table-query v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search"></vk-data-table-query>
		<!-- 表格搜索组件结束 -->

		<!-- 自定义按钮区域开始 -->
		<view>
			<el-row>
				<el-button type="success" size="small" icon="el-icon-circle-plus-outline"
					v-if="$hasRole('admin') || $hasPermission('hrm-salary-config-add')" @click="addBtn">添加</el-button>
				<el-button type="primary" size="small" icon="el-icon-edit-outline"
					v-if="$hasRole('admin') || $hasPermission('hrm-salary-config-add')" @click="exportExcelAll"> 导出全部
				</el-button>
				<el-upload style="display: inline-block;margin-left: 20rpx;margin-right: 20rpx;" accept=".xlsx, .xls"
					:auto-upload="false" :limit="1" :show-file-list="false" :file-list="fileList"
					v-if="$hasRole('admin') || $hasPermission('hrm-salary-config-add')" :on-change="handleChange"
					action="">
					<el-button type="primary" size="small" icon="el-icon-upload2">导入excel</el-button>
				</el-upload>
				<el-button type="primary" size="small" icon="el-icon-tickets"
					v-if="$hasRole('admin') || $hasPermission('hrm-salary-config-add')" @click="exportExcelModel"> 下载模版
				</el-button>
			</el-row>
		</view>
		<!-- 自定义按钮区域结束 -->

		<!-- 表格组件开始 -->
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:right-btns="table1.rightBtns" :selection="true" :row-no="true" :pagination="true" @update="updateBtn"
			@delete="deleteBtn" @current-change="currentChange" @selection-change="selectionChange"></vk-data-table>
		<!-- 表格组件结束 -->

		<!-- 添加或编辑的弹窗开始 -->
		<vk-data-dialog v-model="form1.props.show" :title="form1.props.title" width="800px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form v-model="form1.data" :rules="form1.props.rules" :action="form1.props.action"
				:form-type="form1.props.formType" :columns='form1.props.columns' label-width="120px"
				:before-action="form1.props.beforeAction" :inline="true" :columnsNumber="2"
				@success="form1.props.show = false;refresh();"></vk-data-form>
		</vk-data-dialog>
		<!-- 添加或编辑的弹窗结束 -->

		<!-- 页面内容结束 -->
	</view>
</template>

<script>
	let vk = uni.vk; // vk实例
	let originalForms = {}; // 表单初始化数据
	const colWidth = 200;
	let nowy = new Date(vk.pubfn.getOffsetTime(new Date(), {
		mode: "before", // after 之后 before 之前
	})).getFullYear();

	let nowm = new Date(vk.pubfn.getOffsetTime(new Date(), {
		mode: "before", // after 之后 before 之前
	})).getMonth();

	let nowm1 = nowm > 9 ? nowm : `0${nowm}`;

	const nowym = vk.myfn.normalizeMonth(`${nowy}-${nowm1}`);

	// 薪资明细字段（月薪校验用）
	const SALARY_DETAIL_FIELDS = [
		'base_salary',
		'performance_salary',
		'overtime_fee',
		'penalty_fund',
		'housing_fund',
		'annual_allowance',
		'floating_bonus',
		'confidentiality_fee'
	];

	// 计算薪资明细合计
	function calcSalaryDetailSum(data) {
		return SALARY_DETAIL_FIELDS.reduce((sum, key) => {
			const v = Number(data[key]);
			return sum + (isNaN(v) ? 0 : v);
		}, 0);
	}

	// 计算两个对象的差异字段（仅比较薪资相关字段）
	function getSalaryDiff(oldData, newData) {
		const keys = ['salary_type', 'total_salary', 'rest_type', 'confirm_id', 'comment', ...SALARY_DETAIL_FIELDS];
		const diff = {};
		keys.forEach(key => {
			const oldVal = oldData[key] === undefined || oldData[key] === null ? '' : oldData[key];
			const newVal = newData[key] === undefined || newData[key] === null ? '' : newData[key];
			// 数值比较用 Number
			const isNumberField = key === 'salary_type' || key === 'total_salary' ||
				SALARY_DETAIL_FIELDS.includes(key);
			const oldCmp = isNumberField ? (Number(oldVal) || 0) : String(oldVal);
			const newCmp = isNumberField ? (Number(newVal) || 0) : String(newVal);
			if (oldCmp !== newCmp) {
				diff[key] = {
					old: oldVal,
					new: newVal
				};
			}
		});
		return diff;
	}

	export default {
		data() {
			// 页面数据变量
			return {
				fileList: [],
				// 页面是否请求中或加载中
				loading: false,
				// init请求返回的数据
				data: {

				},
				// 表格相关开始 -----------------------------------------------------------
				table1: {
					// 表格数据请求地址
					action: "admin/hrm/salary/sys/employees/getList",
					//按钮显示
					rightBtns: [{
							mode: 'detail_auto',
							title: '详细',
							show: (item) => {
								return this.$hasRole('admin') || this.$hasPermission('hrm-salary-config-view')
							}
						},
						{
							mode: 'update',
							title: '编辑',
							show: (item) => {
								return this.$hasRole('admin') || this.$hasPermission('hrm-salary-config-edit')
							}
						},
						{
							mode: 'delete',
							title: '删除',
							show: (item) => {
								return this.$hasRole('admin') || this.$hasPermission('hrm-salary-config-delete')
							}
						}
					],
					// 表格字段显示规则
					columns: [{
							"key": "employees.employee_name",
							"title": "员工姓名",
							"type": "text",
							"width": colWidth - 100
						},
						{
							"key": "card",
							"title": "身份证号码",
							"type": "text",
							"width": colWidth
						},
						{
							"key": "employees.departments.department_name",
							"title": "部门",
							"type": "text",
							"width": colWidth
						},
						{
							"key": "employees.positions.position_name",
							"title": "职务",
							"type": "text",
							"width": colWidth - 100
						},
						{
							"key": "employees.hire_date",
							"title": "入职日期",
							"type": "date",
							"dateType": "date",
							"valueFormat": "yyyy-MM-dd",
							"width": colWidth - 100
						},
						{
							"key": "salary_type",
							"title": "工资类型",
							"type": "number",
							"width": colWidth - 100,
							formatter: function(val, row, column, index) {
								if (row.salary_type == 1) return '月薪';
								if (row.salary_type == 2) return '日薪';
								if (row.salary_type == 3) return '时薪';
							}
						},
						{
							"key": "total_salary",
							"title": "综合工资",
							"type": "html",
							"width": colWidth - 100,
							formatter: function(val, row, column, index) {
								if (row.salary_type == 1) return `<text>${row.total_salary}/月</text>`;
								if (row.salary_type == 2) return `<text>${row.total_salary}/天</text>`;
								if (row.salary_type == 3) return `<text>${row.total_salary}/时</text>`;
							}
						},
						// ===== 新增薪资明细列开始 =====
						{
							"key": "base_salary",
							"title": "基本工资",
							"type": "number",
							"width": colWidth - 100
						},
						{
							"key": "performance_salary",
							"title": "绩效工资",
							"type": "number",
							"width": colWidth - 100
						},
						{
							"key": "overtime_fee",
							"title": "固定加班",
							"type": "number",
							"width": colWidth - 100
						},
						{
							"key": "penalty_fund",
							"title": "社保补偿金",
							"type": "number",
							"width": colWidth - 100
						},
						{
							"key": "housing_fund",
							"title": "公积补偿金",
							"type": "number",
							"width": colWidth - 100
						},
						{
							"key": "annual_allowance",
							"title": "年度补偿金",
							"type": "number",
							"width": colWidth - 100
						},
						{
							"key": "floating_bonus",
							"title": "浮动奖励",
							"type": "number",
							"width": colWidth - 100
						},
						{
							"key": "confidentiality_fee",
							"title": "保密费",
							"type": "number",
							"width": colWidth - 100
						},
						// ===== 新增薪资明细列结束 =====
						{
							"key": "rest_type",
							"title": "休息制度",
							"type": "text",
							"width": colWidth - 100,
							formatter: function(val, row, column, index) {
								if (val == 'SINGLE_OFF') return '单休';
								if (val == 'DOUBLE_OFF') return '双休';
								if (val == 'ALTERNATE') return '大小周';
								if (val == 'NO_OFF') return '无休';
							}
						},
						{
							"key": "confirm_id",
							"title": "确认人姓名",
							"type": "text",
							"width": colWidth - 100
						},
						{
							"key": "comment",
							"title": "备注",
							"type": "text",
							"width": colWidth,
							"show": ["detail"]
						},
						{
							"key": "update_date",
							"title": "更新时间",
							"type": "time",
							"width": colWidth,
							"show": ["detail"]
						},
						{
							"key": "users.nickname",
							"title": "更新人",
							"type": "text",
							"width": colWidth,
							"show": ["detail"]
						}
					],
					// 多选框选中的值
					multipleSelection: [],
					// 当前高亮的记录
					selectItem: ""
				},
				// 表格相关结束 -----------------------------------------------------------
				// 表单相关开始 -----------------------------------------------------------
				// 查询表单请求数据
				queryForm1: {
					// 查询表单数据源，可在此设置默认值
					formData: {

					},
					// 查询表单的字段规则 fieldName:指定数据库字段名,不填默认等于key
					columns: [{
							key: "card",
							title: "",
							type: "table-select",
							placeholder: "选择员工",
							action: "admin/hrm/attendance/sys/getList",
							multiple: false,
							columns: [{
									key: "employee_name",
									title: "员工姓名",
									type: "text",
									nameKey: true
								},
								{
									key: "card",
									title: "身份证号码",
									type: "text",
									idKey: true

								}
							],
							queryColumns: [{
									key: "employee_name",
									title: "员工姓名",
									type: "text",
									width: 150,
									mode: "%%"
								},
								{
									key: "card",
									title: "身份证号码",
									type: "text",
									width: 150,
									mode: "%%"
								}

							]
						},
						{
							key: "confirm_id",
							title: "确认人",
							type: "text",
							width: 150,
							mode: "%%"
						},
						{
							key: "salary_type",
							title: "工资类型",
							type: "select",
							width: colWidth - 100,
							data: [{
									value: 1,
									label: "月薪"
								},
								{
									value: 2,
									label: "日薪"
								},
								{
									value: 3,
									label: "时薪"
								}
							],
							mode: "="
						}
					]
				},
				form1: {
					// 表单请求数据，此处可以设置默认值
					data: {
						rest_type: 'NO_OFF',
						base_salary: 2700,
						salary_type: 1
					},
					// 表单属性
					props: {
						// 表单请求地址
						action: "",
						// 表单字段显示规则
						columns: [{
								key: "card",
								title: "姓名",
								type: "table-select",
								placeholder: "选择员工",
								action: "admin/hrm/employees/sys/getList",
								multiple: false,
								columns: [{
										key: "employee_name",
										title: "员工姓名",
										type: "text",
										nameKey: true
									},
									{
										key: "card",
										title: "身份证号码",
										type: "text",
										idKey: true

									}
								],
								queryColumns: [{
										key: "employee_name",
										title: "员工姓名",
										type: "text",
										width: 150,
										mode: "%%"
									},
									{
										key: "card",
										title: "身份证号码",
										type: "text",
										width: 150,
										mode: "%%"
									}

								]
							},
							{
								"key": "salary_type",
								"title": "工资类型",
								"type": "radio",
								"width": colWidth,
								"data": [{
									"value": 1,
									"label": "月薪"
								}, {
									"value": 2,
									"label": "日薪"
								}, {
									"value": 3,
									"label": "时薪"
								}],
								watch: ({
									value,
									formData
								}) => {
									// 切到非月薪时，清空休息制度									
									if (value !== 1) {
										formData.rest_type = 'NO_OFF';
									}
								}
							},
							{
								"key": "total_salary",
								"title": "综合工资",
								"precision": 0,
								"type": "number",
								"width": colWidth
							},
							// ===== 新增薪资明细字段开始 =====
							{
								"key": "base_salary",
								"title": "基本工资",
								"precision": 0,
								"type": "number",
								"width": colWidth
							},
							{
								"key": "performance_salary",
								"title": "绩效工资",
								"precision": 0,
								"type": "number",
								"width": colWidth
							},
							{
								"key": "overtime_fee",
								"title": "固定加班",
								"precision": 0,
								"type": "number",
								"width": colWidth
							},
							{
								"key": "penalty_fund",
								"title": "社保补偿金",
								"precision": 0,
								"type": "number",
								"width": colWidth
							},
							{
								"key": "housing_fund",
								"title": "公积补偿金",
								"precision": 0,
								"type": "number",
								"width": colWidth
							},
							{
								"key": "annual_allowance",
								"title": "年度补偿金",
								"precision": 0,
								"type": "number",
								"width": colWidth
							},
							{
								"key": "floating_bonus",
								"title": "浮动奖励",
								"precision": 0,
								"type": "number",
								"width": colWidth
							},
							{
								"key": "confidentiality_fee",
								"title": "保密费",
								"precision": 0,
								"type": "number",
								"width": colWidth
							},
							// ===== 新增薪资明细字段结束 =====
							{
								"key": "rest_type",
								"title": "休息制度",
								"type": "select",
								"width": colWidth,
								"data": [{
									"value": 'NO_OFF',
									"label": "无休"
								}, {
									"value": 'SINGLE_OFF',
									"label": "单休"
								}, {
									"value": 'DOUBLE_OFF',
									"label": "双休"
								}, {
									"value": 'ALTERNATE',
									"label": "大小周"
								}],
								watch: ({
									value,
									formData
								}) => {
									// 切到非月薪时，清空休息制度									
									if (formData.salary_type !== 1) {
										formData.rest_type = 'NO_OFF';
									}
								}
							},
							{
								key: "confirm_id",
								title: "确认人",
								type: "text",
								width: colWidth
							},
							{
								key: "comment",
								title: "备注",
								type: "textarea",
								maxlength: "100",
								showWordLimit: true,
								width: colWidth,
								autosize: {
									minRows: 4,
									maxRows: 10
								}
							}
						],
						// ===== 请求前拦截：月薪人员基本工资必填 + 薪资明细合计必须等于综合工资 + 修改写日志 =====
						beforeAction: async (formData) => {
							// 1. 月薪人员：基本工资不能为空（不能为空、不能为 0、不能为负数）
							if (formData.salary_type === 1) {
								const baseSalary = Number(formData.base_salary);
								if (formData.base_salary === undefined || formData.base_salary === null ||
									formData.base_salary === '' || isNaN(baseSalary) || baseSalary <= 0) {
									vk.toast('月薪人员基本工资不能为空且必须大于 0', 'none', 3000);
									return false;
								}
							}

							// 2. 月薪人员：8 项薪资明细合计必须等于综合工资
							if (formData.salary_type === 1) {
								const detailSum = calcSalaryDetailSum(formData);
								const total = Number(formData.total_salary) || 0;
								if (detailSum !== total) {
									vk.toast(
										`月薪人员薪资明细合计(${detailSum})必须等于综合工资(${total})`,
										'none', 3000
									);
									return false;
								}
							}

							// 3. 修改时：写入日志（记录修改前后的差异）
							if (this.form1.props.formType === 'update') {
								try {
									const oldData = this.form1._originalData || {};
									const diff = getSalaryDiff(oldData, formData);
									if (Object.keys(diff).length > 0) {
										await vk.callFunction({
											url: 'admin/hrm/salary/sys/employees/addLog',
											title: '记录日志中...',
											data: {
												salary_id: formData._id,
												card: formData.card,
												diff: diff,
												old_data: oldData,
												new_data: formData
											}
										});
									}
								} catch (e) {
									console.error('写入薪资修改日志失败:', e);
									// 日志写入失败不阻断主流程，仅提示
									vk.toast('薪资修改日志记录失败，请联系管理员', 'none', 3000);
								}
							}

							// 返回 formData 继续提交
							return formData;
						},
						// 表单验证规则
						rules: {
							card: [{
								required: true,
								message: "该项不能为空",
								trigger: ['blur', 'change']
							}],
							total_salary: [{
								required: true,
								message: "该项不能为空",
								trigger: ['blur', 'change']
							}],
							salary_type: [{
								required: true,
								message: "该项不能为空",
								trigger: ['blur', 'change']
							}],
							confirm_id: [{
								required: true,
								message: "该项不能为空",
								trigger: ['blur', 'change']
							}],
							// 月薪人员基本工资必填
							base_salary: [{
								validator: (rule, value, callback) => {
									if (this.form1.data.salary_type === 1) {
										const v = Number(value);
										if (value === undefined || value === null || value === '' ||
											isNaN(v) || v <= 0) {
											callback(new Error('月薪人员基本工资不能为空且必须大于 0'));
											return;
										}
									}
									callback();
								},
								trigger: ['blur', 'change']
							}],
							contract_days: [{
								validator: (rule, value, callback) => {
									if (this.form1.data.salary_type === 1 && (!value ||
											value <= 0)) {
										callback(new Error('月薪人员合同天数不能为空'));
									} else {
										callback();
									}
								},
								trigger: ['blur', 'change']
							}]
						},
						// add 代表添加 update 代表修改
						formType: "",
						// 弹窗标题
						title: "",
						// 是否显示表单的弹窗
						show: false
					}
				},
				// 其他弹窗表单
				formDatas: {},
				// 表单相关结束 -----------------------------------------------------------
			};
		},
		// 监听 - 页面每次【加载时】执行(如：前进)
		onLoad(options = {}) {
			this.options = options;
			this.init(options);
		},
		// 监听 - 页面【首次渲染完成时】执行。注意如果渲染速度快，会在页面进入动画完成前触发
		onReady() {

		},
		// 监听 - 页面每次【显示时】执行(如：前进和返回) (页面每次出现在屏幕上都触发，包括从下级页面点返回露出当前页面)
		onShow() {

		},
		// 监听 - 页面每次【隐藏时】执行(如：返回)
		onHide() {

		},
		// 函数
		methods: {
			// 页面数据初始化函数
			init(options) {
				originalForms["form1"] = vk.pubfn.copyObject(this.form1);
			},
			// 页面跳转
			pageTo(path) {
				vk.navigateTo(path);
			},
			// 表单重置
			resetForm() {
				vk.pubfn.resetForm(originalForms, this);
			},
			// 搜索
			search() {
				this.$refs.table1.search();
			},
			// 刷新
			refresh() {
				this.$refs.table1.refresh();
			},
			// 获取当前选中的行的数据
			getCurrentRow() {
				return this.$refs.table1.getCurrentRow();
			},
			// 监听 - 行的选中高亮事件
			currentChange(val) {
				this.table1.selectItem = val;
			},
			// 当选择项发生变化时会触发该事件
			selectionChange(list) {
				this.table1.multipleSelection = list;
			},
			// 显示添加页面
			addBtn() {
				this.resetForm();
				this.form1._originalData = null;
				this.form1.props.action = 'admin/hrm/salary/sys/employees/add';
				this.form1.props.formType = 'add';
				this.form1.props.title = '添加';
				this.form1.props.show = true;
			},
			// 显示修改页面（所有工资类型都弹重要提示）
			updateBtn({
				item
			}) {
				// 保存修改前原始数据，用于日志差异对比
				this.form1._originalData = vk.pubfn.copyObject(item);

				this.form1.props.action = 'admin/hrm/salary/sys/employees/update';
				this.form1.props.formType = 'update';
				this.form1.props.title = '编辑';

				// 所有工资类型修改时均弹出重要提示				
				vk.confirm(					
					'修改薪资数据会影响本月工资核算！\n' +
					'建议在工资发放完成后再进行修改，以免造成工资计算错误。所有修改操作都将被记录日志，以便日后追溯。\n' +
					'是否继续修改？',
					'重要提示',
					'继续修改',
					'取消',
					(res) => {
						if (res.confirm) {
							this.form1.data = item;
							this.form1.props.show = true;
						}
					}
				)
			},
			// 删除按钮
			deleteBtn({
				item,
				deleteFn
			}) {
				deleteFn({
					action: "admin/hrm/salary/sys/employees/delete",
					data: {
						_id: item._id
					},
				});
			},

			//导入xls表格文件
			handleChange(file) {
				let typeObj = {
					card: {
						"title": "身份证号码",
						"type": "text"
					},
					salary_type: {
						"title": "工资类型",
						"type": "text"
					},
					total_salary: {
						"title": "综合工资",
						"type": "number"
					},
					// ===== 新增薪资明细开始 =====
					base_salary: {
						"title": "基本工资",
						"type": "number"
					},
					performance_salary: {
						"title": "绩效工资",
						"type": "number"
					},
					overtime_fee: {
						"title": "固定加班",
						"type": "number"
					},
					penalty_fund: {
						"title": "社保补偿金",
						"type": "number"
					},
					housing_fund: {
						"title": "公积补偿金",
						"type": "number"
					},
					annual_allowance: {
						"title": "年度补偿金",
						"type": "number"
					},
					floating_bonus: {
						"title": "浮动奖励",
						"type": "number"
					},
					confidentiality_fee: {
						"title": "保密费",
						"type": "number"
					},
					// ===== 新增薪资明细结束 =====
					rest_type: {
						"title": "休息制度",
						"type": "text"
					},
					confirm_id: {
						"title": "确认人",
						"type": "text"
					},
					comment: {
						"title": "备注",
						"type": "text"
					}
				};
				try {
					this.$iexcel.importExcel(file.raw, typeObj, async (res) => {

						if (!res || res.length === 0) {
							return vk.alert('Excel中没有数据！');
						}

						const cards = res.map(item => item.card).filter(card => card);
						if (cards.length === 0) {
							return vk.alert('Excel中没有有效的身份证号码！');
						}

						vk.toast('获取员工信息中...');
						const employeeMap = await vk.myfn.batchGetEmployeeInfo(
							cards);
						if (!employeeMap) {
							return vk.alert('获取员工信息失败！');
						}

						const validData = [];
						const errorData = [];

						for (const item of res) {
							if (!item.card) {
								errorData.push({
									item,
									reason: '身份证号码不能为空'
								});
								continue;
							}

							const employeeInfo = employeeMap.get(item.card);
							if (!employeeInfo) {
								errorData.push({
									item,
									reason: '未找到对应的员工信息'
								});
								continue;
							}

							// 工资类型转换
							if (item.salary_type === "月薪" || item.salary_type === 1) {
								item.salary_type = 1;
							} else if (item.salary_type === "日薪" || item.salary_type ===
								2) {
								item.salary_type = 2;
							} else {
								item.salary_type = 3;
							}

							// 休息制度转换（SINGLE_OFF / DOUBLE_OFF / ALTERNATE / "NO_OFF"）
							if (item.rest_type === "单休") {
								item.rest_type = "SINGLE_OFF";
							} else if (item.rest_type === "双休") {
								item.rest_type = "DOUBLE_OFF";
							} else if (item.rest_type === "大小周") {
								item.rest_type = "ALTERNATE";
							} else {
								item.rest_type = "NO_OFF"
							}

							// 非月薪人员合同天数置 0
							if (item.salary_type !== 1) {
								item.contract_days = 0;
							}

							// 月薪人员校验：基本工资不能为空
							if (item.salary_type === 1) {
								const baseSalary = Number(item.base_salary);
								if (item.base_salary === undefined || item.base_salary === null ||
									item.base_salary === '' || isNaN(baseSalary) || baseSalary <= 0) {
									errorData.push({
										item,
										reason: '月薪人员基本工资不能为空且必须大于 0'
									});
									continue;
								}
							}

							// 月薪人员校验薪资明细合计 == 综合工资
							if (item.salary_type === 1) {
								const detailSum = calcSalaryDetailSum(item);
								const total = Number(item.total_salary) || 0;
								if (detailSum !== total) {
									errorData.push({
										item,
										reason: `月薪人员薪资明细合计(${detailSum})不等于综合工资(${total})`
									});
									continue;
								}
							}

							item.update_date = new Date().getTime();
							item.update_id = vk.getVuex('$user.userInfo._id');

							item.card = employeeInfo.card;
							validData.push(item);
						}

						if (errorData.length > 0) {
							const errorMsg = errorData.slice(0, 5).map(err =>
								`身份证: ${err.item.card} - ${err.reason}`
							).join('\n');

							if (errorData.length > 5) {
								errorMsg += `\n...还有${errorData.length - 5}条错误数据`;
							}

							return vk.alert(`所有数据验证失败:\n${errorMsg}`, "导入失败", "确定");
						}

						const empCards = validData.map(item => item.card).filter(
							card =>
							card);

						let delRes = await vk.callFunction({
							url: 'admin/hrm/salary/sys/employees/deleteAll',
							title: '删除中...',
							data: {
								cards: empCards
							}
						})

						if (delRes.code != 0) {
							return vk.alert(`员工定薪明细删除失败！`);
						}

						vk.toast('开始导入数据...');
						const result = await vk.callFunction({
							url: 'admin/hrm/salary/sys/employees/addAll',
							title: '请求中...',
							data: {
								items: validData
							},
						});

						if (result.code === 0) {
							let resultMessage = `导入完成！成功: ${result.id.length}条`;
							vk.alert(resultMessage, "导入成功", "确定", () => {
								this.refresh();
							})
						} else {
							vk.alert(`导入Excel失败!`, "系统错误", "确定");
							}
					})

				} catch (error) {
					console.error('导入Excel失败:', error);
					vk.alert(`导入Excel失败: ${error.message}`, "系统错误", "确定");
				} finally {
					this.fileList = [];
				}

			},
			// 导入xls表格文件模版
			exportExcelModel() {
				this.$refs.table1.exportExcel({
					fileName: new Date().getFullYear() + '员工定薪表模版',
					title: "正在导入数据...",
					columns: [{
							"key": "employees.employee_name",
							"title": "员工姓名",
							"type": "text"
						}, {
							"key": "card",
							"title": "身份证号码",
							"type": "text"
						},
						{
							"key": "salary_type",
							"title": "工资类型",
							"type": "number",
							formatter: function(val, row, column, index) {
								if (val == 1) return '月薪';
								if (val == 2) return '日薪';
								if (val == 3) return '时薪';
							}
						},
						{
							"key": "total_salary",
							"title": "综合工资",
							"precision": 0,
							"type": "number"
						},
						// ===== 新增模版薪资明细开始 =====
						{
							"key": "base_salary",
							"title": "基本工资",
							"precision": 0,
							"type": "number"
						},
						{
							"key": "performance_salary",
							"title": "绩效工资",
							"precision": 0,
							"type": "number"
						},
						{
							"key": "overtime_fee",
							"title": "固定加班",
							"precision": 0,
							"type": "number"
						},
						{
							"key": "penalty_fund",
							"title": "社保补偿金",
							"precision": 0,
							"type": "number"
						},
						{
							"key": "housing_fund",
							"title": "公积补偿金",
							"precision": 0,
							"type": "number"
						},
						{
							"key": "annual_allowance",
							"title": "年度补偿金",
							"precision": 0,
							"type": "number"
						},
						{
							"key": "floating_bonus",
							"title": "浮动奖励",
							"precision": 0,
							"type": "number"
						},
						{
							"key": "confidentiality_fee",
							"title": "保密费",
							"precision": 0,
							"type": "number"
						},
						// ===== 新增模版薪资明细结束 =====
						{
							"key": "rest_type",
							"title": "休息制度",
							"type": "text",
							formatter: function(val, row, column, index) {
								if (val == 'SINGLE_OFF') return '单休';
								if (val == 'DOUBLE_OFF') return '双休';
								if (val == 'ALTERNATE') return '大小周';
								if (val == 'NO_OFF') return '无休';
							}
						},
						{
							"key": "confirm_id",
							"title": "确认人",
							"type": "text"
						},
						{
							"key": "comment",
							"title": "备注",
							"type": "text"
						}
					],
					pageIndex: 1,
					pageSize: 1, // 此值为-1，代表导出所有数据
				});
			},
			// 导出xls表格文件（全部数据）
			exportExcelAll() {
				this.$refs.table1.exportExcel({
					fileName: new Date().getFullYear() + '人员定薪信息',
					title: "正在导出数据...",
					columns: this.table1.columns.filter(
						(c) => !["update_date", "users.nickname"]
						.includes(c.key)
					),
					pageIndex: 1,
					pageSize: -1, // 此值为-1，代表导出所有数据
				});
			}
		},
		// 监听属性
		watch: {

		},
		// 计算属性
		computed: {

		}
	};
</script>
<style lang="scss" scoped>
	.page-body {}
</style>