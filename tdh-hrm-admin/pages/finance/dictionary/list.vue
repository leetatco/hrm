<template>
	<view class="page-body">
		<vk-data-table-query ref="queryForm1" v-model="queryForm1.formData" :columns="queryForm1.columns"
			@search="search" @reset="resetForm"></vk-data-table-query>
		<!-- 按钮区 -->
		<view>
			<el-row>
				<el-button type="success" size="small" icon="el-icon-circle-plus-outline"
					v-if="$hasRole('admin') || $hasPermission('finance-dictionary-add')" @click="addBtn">添加</el-button>
				<el-button type="primary" size="small" icon="el-icon-edit-outline"
					v-if="$hasRole('admin') || $hasPermission('finance-dictionary-add')"
					@click="exportExcelAll">导出全部</el-button>
			</el-row>
		</view>
		<vk-data-table ref="table1" :action="table1.action" :columns="table1.columns" :query-form-param="queryForm1"
			:right-btns="table1.rightBtns" :row-no="true" :pagination="true" @update="updateBtn"
			@delete="deleteBtn"></vk-data-table>

		<vk-data-dialog v-model="form1.props.show" :title="form1.props.title" width="600px" mode="form"
			:close-on-click-modal="false">
			<vk-data-form ref="form1" v-model="form1.data" :rules="form1.props.rules" :action="form1.props.action"
				:form-type="form1.props.formType" :columns="form1.props.columns" label-width="90px" :columnsNumber="1"
				@success="form1.props.show = false; refresh();"></vk-data-form>
		</vk-data-dialog>
	</view>
</template>

<script>
	let vk = uni.vk;
	let originalForms = {};
	const typeOptions = [{
			value: "customer",
			label: "客户"
		},
		{
			value: "supplier",
			label: "供应商"
		},
		{
			value: "receivable_category",
			label: "应收款项分类"
		},
		{
			value: "invoice_type",
			label: "开票类型"
		},
		{
			value: "payment_way",
			label: "收付款途径"
		}
	];
	export default {
		data() {
			return {
				table1: {
					action: "admin/finance/dictionary/sys/getList",
					rightBtns: [{
							mode: "detail_auto",
							title: "详细",
							show: () => this.$hasRole('admin') || this.$hasPermission('finance-dictionary-view')
						},
						{
							mode: "update",
							title: "编辑",
							show: () => this.$hasRole('admin') || this.$hasPermission('finance-dictionary-edit')
						},
						{
							mode: "delete",
							title: "删除",
							show: () => this.$hasRole('admin') || this.$hasPermission('finance-dictionary-delete')
						}
					],
					columns: [{
							key: "type",
							title: "字典类型",
							type: "text",
							width: 160,
							formatter: (val) => {
								const item = typeOptions.find(i => i.value === val);
								return item ? item.label : val;
							}
						},
						{
							key: "code",
							title: "编码",
							type: "text",
							width: 160
						},
						{
							key: "name",
							title: "名称",
							type: "text",
							width: 220
						},
						{
							key: "status",
							title: "状态",
							type: "text",
							width: 90,
							formatter: (val) => val === 1 ? "启用" : "停用"
						},
						{
							key: "sort",
							title: "排序",
							type: "number",
							width: 80
						},
						{
							key: "remark",
							title: "备注",
							type: "text",
							width: 200
						},
						{
							key: "users.nickname",
							title: "最后修改人",
							type: "text",
							width: 120,
							show: ["detail"]
						},
						{
							key: "update_date",
							title: "更新时间",
							type: "time",
							width: 160,
							show: ["detail"]
						}
					]
				},
				queryForm1: {
					formData: {},
					columns: [{
							key: "type",
							title: "字典类型",
							type: "select",
							width: 160,
							mode: "=",
							data: typeOptions
						},
						{
							key: "name",
							title: "名称",
							type: "text",
							width: 200,
							mode: "%%"
						},
						{
							key: "code",
							title: "编码",
							type: "text",
							width: 160,
							mode: "%%"
						},
						{
							key: "status",
							title: "状态",
							type: "select",
							width: 120,
							data: [{
								"value": 1,
								"label": "启用"
							}, {
								"value": 2,
								"label": "停用"
							}],
							mode: "="
						}
					]
				},
				form1: {
					data: {
						status: 1,
						sort: 0
					},
					props: {
						action: "",
						columns: [{
								key: "type",
								title: "字典类型",
								type: "select",
								width: 300,
								data: typeOptions,
								watch: async ({
									value
								}) => {
									// 只在新增时自动生成，编辑不覆盖已有编码
									if (this.form1.props.formType !== "add") return;
									if (vk.pubfn.isNull(value)) return;
									const res = await vk.callFunction({
										url: "common/sys/nextCode/index",
										title: "生成编码...",
										data: {
											dbName: "fin-dictionary",
											fieldName: "code",
											digits: 3,
											whereJson: {
												type: value
											}
										}
									});
									if (res.code === 0 && res.nextCode) {
										this.$set(this.form1.data, "code", res.nextCode);
									}
								}
							},
							{
								key: "code",
								title: "编码",
								type: "text",
								disabled: true,
								width: 300
							},
							{
								key: "name",
								title: "名称",
								type: "text",
								width: 300
							},
							{
								key: "status",
								title: "状态",
								type: "radio",
								width: 300,
								data: [{
										value: 1,
										label: "启用"
									},
									{
										value: 2,
										label: "停用"
									}
								]
							},
							{
								key: "sort",
								title: "排序",
								type: "number",
								width: 300
							},
							{
								key: "remark",
								title: "备注",
								type: "textarea",
								width: 300,
								autosize: {
									minRows: 2,
									maxRows: 6
								}
							}
						],
						rules: {
							type: [{
								required: true,
								message: "字典类型不能为空",
								trigger: ["blur", "change"]
							}],
							code: [{
								required: true,
								message: "编码不能为空",
								trigger: ["blur", "change"]
							}],
							name: [{
								required: true,
								message: "名称不能为空",
								trigger: ["blur", "change"]
							}]
						},
						formType: "",
						title: "",
						show: false
					}
				}
			};
		},
		onLoad() {
			originalForms["form1"] = vk.pubfn.copyObject(this.form1);
		},
		methods: {
			resetForm() {
				vk.pubfn.resetForm(originalForms, this);
			},
			search() {
				this.$refs.table1.search();
			},
			refresh() {
				this.$refs.table1.refresh();
			},
			addBtn() {
				this.resetForm();
				this.form1.data = {
					status: 1,
					sort: 0
				};
				this.form1.props.action = "admin/finance/dictionary/sys/add";
				this.form1.props.formType = "add";
				this.form1.props.title = "添加字典";
				this.form1.props.show = true;
			},
			updateBtn({
				item
			}) {
				this.form1.props.action = "admin/finance/dictionary/sys/update";
				this.form1.props.formType = "update";
				this.form1.props.title = "编辑字典";
				this.form1.props.show = true;
				this.form1.data = item;
			},
			deleteBtn({
				item,
				deleteFn
			}) {
				deleteFn({
					action: "admin/finance/dictionary/sys/delete",
					data: {
						_id: item._id
					}
				});
			},
			exportExcelAll() {
				this.$refs.table1.exportExcel({
					fileName: "字典明细",
					title: "正在导出数据...",
					columns: this.table1.columns,
					pageIndex: 1,
					pageSize: -1
				});
			}
		}
	};
</script>