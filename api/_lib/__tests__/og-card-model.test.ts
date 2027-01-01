import { describe, expect, it } from 'vitest'

import {
  cardVersion,
  debtCard,
  expenseCard,
  friendsCard,
  groupCard,
  inviteCard,
  profileCard,
  type OgDebt,
  type OgDebtItem,
  type OgExpense,
} from '../og-card-model'

const ha = { id: 'ha', name: 'Trần Thu Hà', avatar_url: null }
const dung = { id: 'dung', name: 'Đỗ Tiến Dũng', avatar_url: null }

function item(overrides: Partial<OgDebtItem> = {}): OgDebtItem {
  return {
    expense_id: 'e1',
    description: 'Lẩu tối thứ Sáu',
    category: 'Food & Drink',
    expense_date: '2026-12-19',
    remaining: 85000,
    settled_amount: 0,
    i_owe_them: true,
    ...overrides,
  }
}

const debt = (items: OgDebtItem[], overrides: Partial<OgDebt> = {}): OgDebt => ({
  viewer: dung,
  counterparty: ha,
  currency: 'VND',
  items,
  ...overrides,
})

function expense(overrides: Partial<OgExpense> = {}): OgExpense {
  return {
    id: 'e1',
    description: 'Lẩu tối thứ Sáu',
    amount: 255000,
    currency: 'VND',
    category: 'Food & Drink',
    expense_date: '2026-12-19',
    payer: { id: 'ha', name: ha.name },
    photo_path: null,
    participants: [
      { user_id: 'ha', name: ha.name, avatar_url: null, remaining: 85000 },
      { user_id: 'dung', name: dung.name, avatar_url: null, remaining: 85000 },
      { user_id: null, name: null, avatar_url: null, remaining: 85000 },
    ],
    ...overrides,
  }
}

describe('debtCard', () => {
  it('says who owes whom, how much and for what, in both languages', () => {
    expect(debtCard(debt([item()]), 'vi')).toMatchObject({
      top: 'Dũng nợ Hà', headline: '85.000đ', sub: 'Lẩu tối thứ Sáu', date: '19/12/2026', title: 'Dũng nợ Hà 85.000đ',
    })
    expect(debtCard(debt([item()]), 'en')).toMatchObject({
      top: 'Dũng owes Hà', headline: '85.000đ', date: 'Dec 19, 2026', title: 'Dũng owes Hà 85.000đ',
    })
  })

  it('shows the same debt whichever side shares the link', () => {
    const mine = debtCard(debt([item()]), 'vi')
    const theirs = debtCard(debt([item({ i_owe_them: false })], { viewer: ha, counterparty: dung }), 'vi')
    expect(theirs).toEqual(mine)
  })

  it('subtracts what is owed back', () => {
    const card = debtCard(debt([item({ remaining: 285000 }), item({ remaining: 60000, i_owe_them: false })]), 'vi')
    expect(card.headline).toBe('225.000đ')
    expect(card.sub).toBe('sau khi trừ qua lại')
    expect(card.rows?.map((row) => row.amount)).toEqual(['285.000đ', '−60.000đ'])
  })

  it('sums the expenses that do not fit', () => {
    const card = debtCard(debt(Array.from({ length: 5 }, () => item({ remaining: 10000 }))), 'en')
    expect(card.rows?.map((row) => [row.label, row.amount])).toEqual([
      ['Lẩu tối thứ Sáu', '10.000đ'],
      ['Lẩu tối thứ Sáu', '10.000đ'],
      ['and 3 more', '30.000đ'],
    ])
    expect(card.headline).toBe('50.000đ')
  })

  it('mends the sheet once everything is paid', () => {
    const card = debtCard(debt([item({ remaining: 0, settled_amount: 85000 })]), 'vi')
    expect(card).toMatchObject({ headline: 'Hết nợ', sub: 'đã trả đủ 85.000đ', tone: 'settled' })
  })

  it('tells people with the same given name apart', () => {
    const lan = { id: 'a', name: 'Nguyễn Thị Lan', avatar_url: null }
    const otherLan = { id: 'b', name: 'Hoàng Lan', avatar_url: null }
    expect(debtCard(debt([item()], { viewer: lan, counterparty: otherLan }), 'vi').top).toBe('Nguyễn Lan nợ Hoàng Lan')
  })
})

describe('expenseCard', () => {
  it('tears off everyone who still owes and counts only them', () => {
    const card = expenseCard(expense(), 'vi')
    expect(card.sub).toBe('2 người còn nợ Hà 170.000đ')
    expect(card.people.map((person) => [person.name, person.paid])).toEqual([
      ['Hà', true], ['Dũng', false], ['Khách', false],
    ])
    expect(card.people.map((person) => person.owes)).toEqual([undefined, '85.000đ', '85.000đ'])
    expect(expenseCard(expense(), 'en').sub).toBe('2 people still owe Hà 170.000đ')
  })

  it('is whole when everyone has paid', () => {
    const paid = expense().participants.map((person) => ({ ...person, remaining: 0 }))
    const card = expenseCard(expense({ participants: paid }), 'vi')
    expect(card).toMatchObject({ strips: true, tone: 'settled', sub: 'cả 3 người đã trả đủ' })
  })

  it('folds a long list without changing the count', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      user_id: `u${i}`, name: `Người ${i}`, avatar_url: null, remaining: i < 2 ? 0 : 1000,
    }))
    const card = expenseCard(expense({ participants: many }), 'vi')
    expect(card.people).toHaveLength(6)
    expect(card.people[5]).toMatchObject({ name: '+7', owes: '7.000đ' })
    expect(card.sub).toBe('10 người còn nợ Hà 10.000đ')
  })
})

describe('other cards', () => {
  const profile = { id: 'ha', full_name: ha.name, avatar_url: null }

  it('names the group, person, friends and inviter in both languages', () => {
    const group = { id: 'g', name: 'Roomies', description: null, avatar_url: null, member_count: 1 }
    expect(groupCard(group, 'en')).toMatchObject({ headline: 'Roomies', sub: '1 member' })
    expect(groupCard(group, 'vi').sub).toBe('1 thành viên')
    expect(profileCard(profile, 'en').title).toBe('Trần Thu Hà on FairPay')
    expect(friendsCard('f', [profile, { id: 'dung', full_name: dung.name, avatar_url: null }], 'vi').headline).toBe('Hà và Dũng')
    expect(inviteCard(profile, 'vi').title).toBe('Hà rủ bạn chia tiền chung')
    expect(inviteCard(null, 'en').title).toBe('Join me on FairPay')
  })
})

describe('cardVersion', () => {
  it('changes when the card does, so chat apps fetch the new picture', () => {
    const before = cardVersion(debtCard(debt([item()]), 'vi'))
    expect(cardVersion(debtCard(debt([item()]), 'vi'))).toBe(before)
    expect(cardVersion(debtCard(debt([item({ remaining: 40000 })]), 'vi'))).not.toBe(before)
    expect(cardVersion(debtCard(debt([item({ photo_path: 'a/b.jpg' })]), 'vi'))).not.toBe(before)
  })
})
