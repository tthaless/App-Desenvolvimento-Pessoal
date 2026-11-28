import { Suspense, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { refreshMembers, useMembers } from '../lib/members'
import { compressImage, errorMessage, squareAvatar } from '../lib/utils'
import { LONG_CACHE } from '../lib/signed'
import type { StreakRow } from '../types'
import Avatar from './Avatar'
import FeedList from './FeedList'
import ProfileDetails from './ProfileDetails'
import ProfileTabs from './ProfileTabs'
import { FeaturedBadges } from './Badges'
import { Camera, Check, ImagePlus, Settings as SettingsIcon, Trash2 } from 'lucide-react'
import ProfileHero from './ProfileHero'
import ProfileStats from './ProfileStats'
import { MAX_PINNED_STATS, PIN_CARDS, PIN_STATS, pinsOf, savePins } from '../lib/pins'
import { lazyScreen } from '../lib/lazy'
import { toast } from '../lib/toast'
import TopBar from './TopBar'
import { SkeletonBlock, SkeletonCard } from './Skeleton'
import { PROFILE_COLORS, colorClass, colorOf } from '../lib/profileColor'
import type { ProfileColor } from '../lib/profileColor'

const Settings = lazyScreen(() => import('./Settings'))

export default function Profile({ userId }: { userId: string }) {
  const me = useMembers().find((m) => m.id === userId)
  const [streaks, setStreaks] = useState<StreakRow[]>([])
  const [editing, setEditing] = useState(false)
  const [color, setColor] = useState<ProfileColor>('padrao')
  const [form, setForm] = useState({ username: '', bio: '', exercises: '' })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)
  const [coverBusy, setCoverBusy] = useState(false)
  const [settings, setSettings] = useState(false)
  const [compact, setCompact] = useState(false)
  const [pins, setPins] = useState<string[]>([])

  useEffect(() => {
    supabase.rpc('streaks').then(({ data, error }) => {
      if (error) toast('Não deu pra carregar as sequências agora.', 'error')
      else setStreaks(((data ?? []) as StreakRow[]).filter((r) => r.user_id === userId))
    })
  }, [userId])

  function startEditing() {
    if (!me) return
    setForm({
      username: me.username,
      bio: me.bio ?? '',
      exercises: me.exercises ?? '',
    })
    setPins(pinsOf(me))
    setColor(colorOf(me.profile_color))
    setError(null)
    setEditing(true)
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const username = form.username.trim()
    if (username.length < 2 || username.length > 20) return setError('O nome precisa ter de 2 a 20 caracteres.')
    setSaving(true)
    setError(null)
    const { error } = await supabase
      .from('profiles')
      .update({
        username,
        bio: form.bio.trim() || null,
        exercises: form.exercises.trim() || null,
      })
      .eq('id', userId)
    if (error) {
      setSaving(false)
      return setError(errorMessage(error))
    }
    if (me && color !== colorOf(me.profile_color)) {
      const res = await supabase
        .from('profiles')
        .update({ profile_color: color === 'padrao' ? null : color })
        .eq('id', userId)
      if (res.error) {
        await refreshMembers()
        setSaving(false)
        return setError(/profile_color/.test(res.error.message) ? 'Falta rodar o SQL da cor do perfil no Supabase.' : errorMessage(res.error))
      }
    }
    if (me && pins.slice().sort().join() !== pinsOf(me).slice().sort().join()) {
      try {
        await savePins(userId, pins)
      } catch (e) {
        await refreshMembers()
        setSaving(false)
        return setError(errorMessage(e))
      }
    }
    await refreshMembers()
    setSaving(false)
    setEditing(false)
    setCompact(false)
    toast('Perfil salvo')
  }

  async function changeAvatar(file: File | undefined) {
    if (!file || !me) return
    setUploading(true)
    setError(null)
    const path = `${userId}/avatar/${Date.now()}.jpg`
    try {
      const blob = await squareAvatar(file)
      const up = await supabase.storage.from('provas').upload(path, blob, { contentType: 'image/jpeg', ...LONG_CACHE })
      if (up.error) throw up.error
      const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', userId)
      if (error) {
        await supabase.storage.from('provas').remove([path])
        throw error
      }
      if (me.avatar_path) await supabase.storage.from('provas').remove([me.avatar_path])
      await refreshMembers()
      toast('Foto de perfil atualizada')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function changeCover(file: File | undefined) {
    if (!file || !me) return
    setCoverBusy(true)
    setError(null)
    const path = `${userId}/capa/${Date.now()}.jpg`
    try {
      const blob = await compressImage(file, 1080, 0.78)
      const up = await supabase.storage.from('provas').upload(path, blob, { contentType: 'image/jpeg', ...LONG_CACHE })
      if (up.error) throw up.error
      const { error } = await supabase.from('profiles').update({ cover_path: path }).eq('id', userId)
      if (error) {
        await supabase.storage.from('provas').remove([path])
        throw error
      }
      if (me.cover_path) await supabase.storage.from('provas').remove([me.cover_path])
      await refreshMembers()
      toast('Plano de fundo atualizado')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setCoverBusy(false)
      if (coverRef.current) coverRef.current.value = ''
    }
  }

  async function removeCover() {
    if (!me?.cover_path) return
    setCoverBusy(true)
    setError(null)
    const { error } = await supabase.from('profiles').update({ cover_path: null }).eq('id', userId)
    if (error) setError(errorMessage(error))
    else {
      await supabase.storage.from('provas').remove([me.cover_path])
      await refreshMembers()
      toast('Plano de fundo removido')
    }
    setCoverBusy(false)
  }

  if (!me)
    return (
      <div className="profile">
        <TopBar title="Perfil" />
        <div className="profile-top profile-head">
          <SkeletonBlock width={96} height={96} radius={48} />
          <SkeletonBlock width={140} height={22} />
          <SkeletonBlock width={200} height={14} />
        </div>
        <SkeletonCard height={160} />
      </div>
    )

  const pinnedStats = pins.filter((p) => PIN_STATS.some((s) => s.id === p)).length
  const togglePin = (id: string) => setPins((cur) => (cur.includes(id) ? cur.filter((p) => p !== id) : [...cur, id]))

  const settingsButton = (
    <button className="icon-btn topbar-btn" onClick={() => setSettings(true)} aria-label="Ajustes">
      <SettingsIcon size={19} aria-hidden />
    </button>
  )

  return (
    <div className={`profile ${colorClass(editing ? color : colorOf(me.profile_color))}`}>
      <TopBar title="Perfil" right={settingsButton} />

      <ProfileHero
        coverUrl={me.cover_url}
        corner={
          <button className="hero-btn" onClick={() => coverRef.current?.click()} disabled={coverBusy} aria-label="Trocar plano de fundo">
            {coverBusy ? '…' : <ImagePlus size={17} aria-hidden />}
          </button>
        }
        avatar={
          <button className="avatar-edit" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Trocar foto de perfil">
            <Avatar name={me.username} url={me.avatar_url} size="xl" />
            <span className="avatar-badge">{uploading ? '…' : <Camera size={15} aria-hidden />}</span>
          </button>
        }
        action={
          !editing && (
            <button className="btn ghost small-btn" onClick={startEditing}>
              Editar perfil
            </button>
          )
        }
        name={me.username}
        badges={<FeaturedBadges member={me} />}
        bio={me.bio ? <p className="profile-bio">{me.bio}</p> : !editing && <p className="muted small">Sem descrição ainda. Toque em Editar perfil.</p>}
        stats={<ProfileStats member={me} />}
        compact={compact && !editing}
      >
        <input ref={coverRef} type="file" accept="image/*" hidden onChange={(e) => changeCover(e.target.files?.[0])} />
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => changeAvatar(e.target.files?.[0])} />
      </ProfileHero>

      {error && <p className="msg error">{error}</p>}

      {editing ? (
        <form className="card edit-form" onSubmit={save}>
          <label>
            Nome no grupo
            <input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} maxLength={20} required />
          </label>
          <label>
            Sobre você
            <textarea
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              maxLength={160}
              rows={3}
              placeholder="Uma frase sobre você ou sua meta"
            />
            <span className="counter">{form.bio.length}/160</span>
          </label>
          <label>
            Exercícios que você faz
            <input
              value={form.exercises}
              onChange={(e) => setForm({ ...form, exercises: e.target.value })}
              maxLength={200}
              placeholder="ex: musculação, corrida, jiu-jitsu"
            />
          </label>
          <div className="cover-field">
            <span>Plano de fundo</span>
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => coverRef.current?.click()} disabled={coverBusy}>
                <ImagePlus size={16} aria-hidden /> {me.cover_path ? 'Trocar' : 'Escolher imagem'}
              </button>
              {me.cover_path && (
                <button type="button" className="btn ghost" onClick={removeCover} disabled={coverBusy}>
                  <Trash2 size={16} aria-hidden /> Remover
                </button>
              )}
            </div>
          </div>
          <fieldset className="pin-field">
            <legend>Cor do perfil</legend>
            <div className="color-options" role="radiogroup" aria-label="Cor do perfil">
              {PROFILE_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={color === c.id}
                  aria-label={c.label}
                  title={c.label}
                  className={`color-dot pcolor-${c.id} ${color === c.id ? 'on' : ''}`}
                  onClick={() => setColor(c.id)}
                >
                  {color === c.id && <Check size={16} strokeWidth={3} aria-hidden />}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="pin-field">
            <legend>Números no perfil</legend>
            <p className="muted small">Até {MAX_PINNED_STATS}. {pinnedStats}/{MAX_PINNED_STATS} escolhidos.</p>
            <div className="pin-options">
              {PIN_STATS.map((p) => {
                const on = pins.includes(p.id)
                return (
                  <button key={p.id} type="button" className={on ? 'on' : ''} aria-pressed={on} disabled={!on && pinnedStats >= MAX_PINNED_STATS} onClick={() => togglePin(p.id)}>
                    {on && <Check size={14} strokeWidth={3} aria-hidden />}
                    {p.label}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <fieldset className="pin-field">
            <legend>Cartões no perfil</legend>
            <div className="pin-options">
              {(Object.keys(PIN_CARDS) as (keyof typeof PIN_CARDS)[]).map((id) => {
                const on = pins.includes(id)
                return (
                  <button key={id} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => togglePin(id)}>
                    {on && <Check size={14} strokeWidth={3} aria-hidden />}
                    {PIN_CARDS[id]}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => setEditing(false)} disabled={saving}>
              Cancelar
            </button>
            <button className="btn primary" disabled={saving}>
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </form>
      ) : (
        <ProfileTabs member={me} viewerId={userId} onSub={(s) => setCompact(s !== 'perfil')}>
          <ProfileDetails member={me} streaks={streaks} />
          <h2 className="section-title">Seus posts das últimas 24h</h2>
          <FeedList userId={userId} authorId={userId} emptyText="Você não postou nada no feed hoje." />
        </ProfileTabs>
      )}

      {settings && (
        <Suspense fallback={null}>
          <Settings userId={userId} onClose={() => setSettings(false)} />
        </Suspense>
      )}
    </div>
  )
}
