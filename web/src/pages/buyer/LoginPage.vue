<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormInstance } from 'element-plus'
import { ApiError } from '../../api/httpClient'
import { useAuthStore } from '../../stores/auth'
import { useCaptcha } from '../../composables/useCaptcha'
import { emailRules, requiredRule } from '../../utils/validators'
import { isCaptchaUnused } from '../../utils/captcha'
import { toRedirectQuery, toSafeRedirect } from '../../utils/redirect'
import { isUnknownResult, toErrorMessage } from '../../utils/errors'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const {
  token: captchaToken,
  imageBase64: captchaImageBase64,
  loadError: captchaLoadError,
  refresh: refreshCaptcha,
} = useCaptcha()

const formRef = ref<FormInstance>()
const form = reactive({ email: '', password: '', captchaAnswer: '' })
// 登入只驗證必填，不套用註冊用的密碼強度規則（後端 LoginRequestValidator 也只要求 NotEmpty，
// 套強度規則會誤擋輸入正確密碼但格式規則後來才調整過的既有帳號）。
const rules = {
  email: emailRules,
  password: [requiredRule('請輸入密碼')],
  captchaAnswer: [requiredRule('請輸入驗證碼')],
}

const UNKNOWN_RESULT_MESSAGE = '未收到登入結果，請輸入新的驗證碼後再登入一次。'

const submitting = ref(false)
const errorMessage = ref('')

onMounted(() => {
  void refreshCaptcha()
})

async function handleSubmit(): Promise<void> {
  errorMessage.value = ''
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    await authStore.login(form.email, form.password, captchaToken.value, form.captchaAnswer)

    const redirect = toSafeRedirect(route.query.redirect)
    if (redirect) {
      await router.push(redirect)
    } else if (authStore.isAdmin) {
      await router.push('/admin')
    } else {
      await router.push('/')
    }
  } catch (error) {
    // 驗證碼只能使用一次，後端可能已經用掉它時換一張
    if (!isCaptchaUnused(error)) {
      form.captchaAnswer = ''
      void refreshCaptcha()
    }
    // 登入請求頻率限制：顯示友善提示，不直接顯示後端原始 ProblemDetails.title 字串
    // （login-rate-limiting design.md 決策 5）。
    if (error instanceof ApiError && error.status === 429) {
      errorMessage.value = '登入嘗試過於頻繁，請稍後再試'
      return
    }
    errorMessage.value = isUnknownResult(error)
      ? UNKNOWN_RESULT_MESSAGE
      : toErrorMessage(error, '登入失敗，請確認帳號密碼是否正確')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <h1>登入</h1>
    <el-alert v-if="errorMessage" :title="errorMessage" type="error" show-icon style="margin-bottom: 16px" />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="80px" @submit.prevent="handleSubmit">
      <el-form-item label="Email" prop="email">
        <el-input v-model="form.email" type="email" autocomplete="username" />
      </el-form-item>
      <el-form-item label="密碼" prop="password">
        <el-input v-model="form.password" type="password" autocomplete="current-password" show-password />
      </el-form-item>
      <el-form-item label="驗證碼">
        <div class="captcha-row">
          <img v-if="captchaImageBase64" :src="`data:image/png;base64,${captchaImageBase64}`" alt="驗證碼圖片" class="captcha-image" />
          <el-button type="default" @click="refreshCaptcha()">看不清楚？換一張</el-button>
        </div>
        <el-alert v-if="captchaLoadError" :title="captchaLoadError" type="warning" show-icon style="margin-top: 8px" />
      </el-form-item>
      <el-form-item label="驗證碼輸入" prop="captchaAnswer">
        <el-input v-model="form.captchaAnswer" maxlength="16" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" :loading="submitting" :disabled="!captchaToken" native-type="submit">登入</el-button>
        <router-link :to="{ name: 'register', query: toRedirectQuery(route.query.redirect) }">還沒有帳號？註冊</router-link>
      </el-form-item>
    </el-form>
  </div>
</template>

<style scoped>
.login-page {
  max-width: 360px;
  margin: 64px auto;
  padding: 0 16px;
}

.captcha-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.captcha-image {
  height: 48px;
}
</style>
