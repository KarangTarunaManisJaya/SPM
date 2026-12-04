export interface KtaIdentityFields {
  memberId: string;
  nik: string;
  joinDate: string;
  ktaCertCode?: string;
}

export function computeKtaCertificateCode(member: KtaIdentityFields): string {
  if (member.ktaCertCode) return member.ktaCertCode;
  const raw = `${member.memberId}|${member.nik}|${member.joinDate}|SPM`;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  }
  const hex = hash.toString(16).toUpperCase().padStart(8, '0');
  return `CERT-SPM-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export function buildKtaQrPayload(member: KtaIdentityFields): string {
  const certCode = member.ktaCertCode || computeKtaCertificateCode(member);
  return `SPM-KTA|${member.memberId}|${certCode}`;
}

export function parseKtaQrPayload(raw: string): { memberId: string; certCode?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { memberId: '' };

  if (trimmed.startsWith('SPM-KTA|')) {
    const parts = trimmed.split('|');
    return {
      memberId: (parts[1] || '').trim(),
      certCode: parts[2] ? parts[2].trim() : undefined,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as { memberId?: string; certCode?: string };
    if (parsed.memberId) {
      return {
        memberId: String(parsed.memberId).trim(),
        certCode: parsed.certCode ? String(parsed.certCode).trim() : undefined,
      };
    }
  } catch {
    // Plain Member ID string fallback
  }

  return { memberId: trimmed };
}
