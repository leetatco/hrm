<template>
	<view class="select-single-wrapper">
		<!-- 触发区域 -->
		<view class="input-box" @click="openPopup">
			<view class="input-content" :class="{ 'is-empty': !displayText }">
				{{ displayText || placeholder }}
			</view>
			<u-icon name="arrow-right" color="#c0c4cc" size="28"></u-icon>
		</view>

		<!-- 原生遮罩弹窗 -->
		<view v-if="showPopup" class="native-mask" @touchmove.stop.prevent @click="closePopup">
			<view class="native-popup" @click.stop>
				<view class="popup-content">
					<view class="popup-header">
						<text class="header-title">{{ field.label || '请选择' }}</text>
						<u-icon name="close" size="32" color="#909399" @click="closePopup"></u-icon>
					</view>
					
					<!-- 搜索框 (如果配置了 action 则显示搜索) -->
					<view class="search-box" v-if="field.action">
						<u-search v-model="keyword" placeholder="搜索关键字" :show-action="false" shape="round" @change="onSearch" @search="onSearch"></u-search>
					</view>

					<!-- 单选列表 -->
					<scroll-view scroll-y class="list-scroll">
						<view v-if="loading" class="loading-box">
							<u-loading-icon text="加载中..."></u-loading-icon>
						</view>
						<template v-else>
							<view 
								v-for="item in list" 
								:key="getVal(item)" 
								class="list-item"
								:class="{ 'is-active': getVal(item) === modelValue }"
								@click="selectItem(item)"
							>
								<view class="item-info">
									<text class="item-name">{{ getLabel(item) }}</text>
									<!-- 如果有 ID，可以显示在下方 -->
									<text class="item-id" v-if="getVal(item) !== getLabel(item)">{{ getVal(item) }}</text>
								</view>
								<u-icon 
									v-if="getVal(item) === modelValue" 
									name="checkmark-circle-fill" 
									color="#2979ff" 
									size="40"
								></u-icon>
							</view>
							<u-empty v-if="list.length === 0" mode="search" text="无数据" marginTop="30"></u-empty>
						</template>
					</scroll-view>
				</view>
			</view>
		</view>
	</view>
</template>

<script setup>
import { ref, watch, computed } from 'vue';

const props = defineProps({
	// 绑定的值 (单选是 String 或 Number)
	modelValue: {
		type: [String, Number],
		default: ''
	},
	// 绑定的显示文本
	namesValue: {
		type: String,
		default: ''
	},
	// 直接接收整个字段 JSON 配置
	field: {
		type: Object,
		default: () => ({})
	},
	disabled: {
		type: Boolean,
		default: false
	}
});

const emit = defineEmits(['update:modelValue', 'update:namesValue', 'change']);

const showPopup = ref(false);
const keyword = ref('');
const loading = ref(false);
const list = ref([]); // 数据列表
const displayText = ref('');

// 从 columns 配置中解析出 value 和 label 对应的 key
const idKey = computed(() => {
	// 兼容单选（没有 columns，直接取 props.value 或者默认 'value'）
	const col = props.field.columns?.find(c => c.idKey);
	return col ? col.key : (props.field.props?.value || 'value');
});
const nameKey = computed(() => {
	const col = props.field.columns?.find(c => c.nameKey);
	return col ? col.key : (props.field.props?.label || 'label');
});

const getVal = (item) => item[idKey.value];
const getLabel = (item) => item[nameKey.value];

// 回显名字
watch(() => props.namesValue, (val) => {
	displayText.value = val;
}, { immediate: true });

// 监听弹窗打开，初始化数据
watch(showPopup, (val) => {
	if (val) {
		keyword.value = '';
		fetchData();
	}
});

const openPopup = () => {
	if (props.disabled) return;
	showPopup.value = true;
};

const closePopup = () => {
	showPopup.value = false;
};

let searchTimer = null;
const onSearch = () => {
	clearTimeout(searchTimer);
	searchTimer = setTimeout(() => {
		fetchData();
	}, 500);
};

// ★ 核心：根据 JSON 动态处理数据源
const fetchData = async () => {
	// 1. 如果是本地静态数据 (options)
	if (props.field.options && Array.isArray(props.field.options)) {
		list.value = props.field.options;
		return;
	}
	
	// 2. 如果是远程接口数据 (action)
	if (!props.field.action) return;
	loading.value = true;
	try {
		const res = await uni.vk.callFunction({
			url: props.field.action,
			data: {
				pageIndex: 1,
				pageSize: 100,
				columns: props.field.queryColumns || props.field.columns || [],
				formData: {
					...(props.field.actionData || {}),
					// 将搜索词同时赋给所有支持模糊搜索的字段
					[props.field.queryColumns?.[0]?.key]: keyword.value || undefined,
					[props.field.queryColumns?.[1]?.key]: keyword.value || undefined
				}
			}
		});
		if (res.code === 0) {
			list.value = res.rows || [];
			
			// 回显名字：如果外部没传 namesValue，尝试在列表里找一下
			if (!displayText.value && props.modelValue) {
				const found = list.value.find(e => getVal(e) === props.modelValue);
				if (found) displayText.value = getLabel(found);
			}
		}
	} catch (e) {
		console.error(e);
	} finally {
		loading.value = false;
	}
};

// 选中
const selectItem = (item) => {
	const val = getVal(item);
	const label = getLabel(item);
	
	displayText.value = label;
	
	emit('update:modelValue', val);
	emit('update:namesValue', label);
	emit('change', { value: val, label: label, item });
	
	closePopup();
};
</script>

<style scoped lang="scss">
.select-single-wrapper {
	.input-box {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 20rpx 24rpx;
		background-color: #f5f7fa;
		border-radius: 8rpx;
		min-height: 80rpx;
		box-sizing: border-box;

		.input-content {
			flex: 1;
			font-size: 28rpx;
			color: #333;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;

			&.is-empty {
				color: #c0c4cc;
			}
		}
	}

	.native-mask {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.5);
		z-index: 9999;
		display: flex;
		flex-direction: column;
		justify-content: flex-end; 
	}

	.native-popup {
		width: 100%;
		background: #fff;
		border-radius: 24rpx 24rpx 0 0;
		overflow: hidden;
		animation: slideUp 0.3s ease-out forwards;
	}

	@keyframes slideUp {
		from { transform: translateY(100%); }
		to { transform: translateY(0); }
	}

	.popup-content {
		display: flex;
		flex-direction: column;
		height: 70vh;
		background: #fff;

		.popup-header {
			display: flex;
			align-items: center;
			justify-content: space-between;
			padding: 30rpx;
			border-bottom: 1rpx solid #f0f2f5;

			.header-title {
				font-size: 32rpx;
				font-weight: 600;
				color: #333;
			}
		}

		.search-box {
			padding: 20rpx 30rpx;
			background: #fff;
			border-bottom: 1rpx solid #f0f2f5;
		}

		.list-scroll {
			flex: 1;
			height: 0;
			background: #f8f9fc;

			.loading-box {
				display: flex;
				justify-content: center;
				padding-top: 50rpx;
			}

			.list-item {
				display: flex;
				align-items: center;
				justify-content: space-between;
				padding: 24rpx 30rpx;
				border-bottom: 1rpx solid #f5f7fa;
				background: #fff;

				&.is-active {
					background: #f0f7ff;
					.item-name {
						color: #2979ff;
						font-weight: 600;
					}
				}

				.item-info {
					display: flex;
					flex-direction: column;
					overflow: hidden;
					flex: 1;

					.item-name {
						font-size: 28rpx;
						color: #333;
						font-weight: 500;
						white-space: nowrap;
						overflow: hidden;
						text-overflow: ellipsis;
					}

					.item-id {
						font-size: 22rpx;
						color: #909399;
						margin-top: 4rpx;
					}
				}
			}
		}
	}
}
</style>