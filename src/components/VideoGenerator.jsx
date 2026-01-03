import { useState, useEffect } from 'react'
import { videoService } from '../services/grsai'
import { supabase } from '../lib/supabase'
import { useNavigate } from 'react-router-dom'
import { Sparkles, Loader2, ShieldOff, Coins } from 'lucide-react'

export default function VideoGenerator() {
    const [prompt, setPrompt] = useState('')
    const [imageFile, setImageFile] = useState(null)
    const [aspectRatio, setAspectRatio] = useState('16:9') // Default to landscape for web
    const [duration, setDuration] = useState(10)
    const [size, setSize] = useState('small')

    const navigate = useNavigate()

    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(null)
    const [canGenerate, setCanGenerate] = useState(true)
    const [userCredits, setUserCredits] = useState(0)
    const [accessLoading, setAccessLoading] = useState(true)
    const [isAdmin, setIsAdmin] = useState(false)

    useEffect(() => {
        checkPermission()
    }, [])

    const checkPermission = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser()
            if (user) {
                const { data, error } = await supabase.from('profiles').select('can_generate, credits, is_admin').eq('id', user.id).single()

                if (error) {
                    console.error("Error fetching permissions:", error)
                }

                if (data) {
                    setUserCredits(data.credits ?? 0)
                    setIsAdmin(data.is_admin ?? false)
                    if (data.can_generate === false) {
                        setCanGenerate(false)
                    }
                }
            }
        } catch (err) {
            console.error("Err in permission check:", err)
        } finally {
            setAccessLoading(false)
        }
    }

    const handleGenerate = async (e) => {
        e.preventDefault()
        if (!prompt.trim()) return
        if (!canGenerate) {
            setError("You do not have permission to generate videos. Please contact the administrator.")
            return
        }

        setLoading(true)
        setError(null)

        try {
            const user = (await supabase.auth.getUser()).data.user
            if (!user) throw new Error('Not authenticated')

            let imageUrl = null

            // 0. Upload Image if selected
            if (imageFile) {
                const fileExt = imageFile.name.split('.').pop()
                const fileName = `${Math.random()}.${fileExt}`
                const filePath = `${user.id}/${fileName}`

                const { error: uploadError } = await supabase.storage
                    .from('uploads')
                    .upload(filePath, imageFile)

                if (uploadError) throw uploadError

                const { data } = supabase.storage
                    .from('uploads')
                    .getPublicUrl(filePath)

                imageUrl = data.publicUrl
            }

            // 1. Calculate Cost & Deduct Credits (ONLY IF NOT ADMIN)
            const cost = size === 'large' ? 50 : 25

            if (!isAdmin) {
                if (userCredits < cost) {
                    throw new Error(`Insufficient credits. This video costs ${cost} credits, but you have ${userCredits}.`)
                }

                // Deduct credits via RPC
                const { data: success, error: creditError } = await supabase.rpc('deduct_credits', {
                    amount: cost,
                    description: `Generating: ${prompt.slice(0, 50)}...`
                })

                if (creditError || !success) {
                    throw new Error("Transaction failed: Insufficient credits or server error.")
                }

                // Updates local state to reflect change immediately 
                setUserCredits(prev => prev - cost)
            }

            // 2. Create Initial DB Record (So we save the prompt even if API fails)
            // We'll update this with the Task ID later
            const { data: videoData, error: initialDbError } = await supabase.from('videos').insert({
                user_id: user.id,
                prompt: prompt,
                status: 'starting', // Temporary status
                video_url: imageUrl,
            }).select().single()

            if (initialDbError) {
                // If we can't save to DB, we should technically refund credits, but for now just throw
                throw new Error("Failed to save request to database: " + initialDbError.message)
            }

            const videoRecordId = videoData.id

            try {
                // 3. Call API
                const options = {
                    aspectRatio,
                    duration: Number(duration),
                    size,
                }
                if (imageUrl) {
                    options.url = imageUrl
                }

                const response = await videoService.generateVideo(prompt, options)
                console.log('Generate API Response:', response)

                const taskId = response.data?.id

                if (!taskId) {
                    throw new Error('Failed to get Task ID from API response.')
                }

                // 4. Update DB with Task ID
                const { error: updateError } = await supabase
                    .from('videos')
                    .update({
                        task_id: taskId,
                        status: 'pending'
                    })
                    .eq('id', videoRecordId)

                if (updateError) throw updateError

                navigate('/history')

            } catch (apiError) {
                console.error("API Generation Failed:", apiError)

                // Mark as failed in DB so admin can see the attempt
                await supabase.from('videos').update({
                    status: 'failed'
                }).eq('id', videoRecordId)

                throw apiError // Re-throw to show error to user
            }

        } catch (err) {
            setError(err.message)
            setLoading(false)
        }
    }

    return (
        <div className="max-w-2xl mx-auto">
            <div className="text-center mb-8">
                <h1 className="text-4xl font-bold mb-4 bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
                    AI Video Generator
                </h1>
                <p className="text-text-secondary mb-4">
                    Transform your text descriptions into stunning videos using Sora-2 technology.
                </p>
                {!isAdmin && (
                    <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border ${userCredits < 25 ? 'bg-red-900/20 border-red-800 text-red-200' : 'bg-bg-secondary border-border text-yellow-500'
                        }`}>
                        <Coins size={16} />
                        <span className="font-bold">{userCredits} Credits</span>
                    </div>
                )}
            </div>

            <div className="card">
                <form onSubmit={handleGenerate}>
                    {/* Prompt Input */}
                    <div className="mb-6">
                        <label className="block text-sm font-medium mb-2">
                            Describe your video
                        </label>
                        <textarea
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder="A futuristic city with flying cars in a cyberpunk style..."
                            rows={4}
                            maxLength={500}
                            className="w-full p-3 bg-bg-primary border border-border rounded focus:border-accent outline-none transition-colors"
                        />
                        <div className="text-right text-xs text-text-secondary mt-1">
                            {prompt.length}/500
                        </div>
                    </div>

                    {/* Advanced Settings Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">

                        {/* Image Upload */}
                        <div className="col-span-1 md:col-span-2">
                            <label className="block text-sm font-medium mb-2">
                                Reference Image (Optional)
                            </label>
                            <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => setImageFile(e.target.files[0])}
                                className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-accent file:text-white hover:file:bg-accent-hover cursor-pointer w-full text-sm text-text-secondary"
                            />
                            {imageFile && (
                                <p className="text-xs text-text-secondary mt-1">
                                    Selected: {imageFile.name}
                                </p>
                            )}
                        </div>

                        {/* Aspect Ratio */}
                        <div>
                            <label className="block text-sm font-medium mb-2">Aspect Ratio</label>
                            <select
                                value={aspectRatio}
                                onChange={(e) => setAspectRatio(e.target.value)}
                                className="w-full p-2 bg-bg-primary border border-border rounded focus:border-accent outline-none"
                            >
                                <option value="16:9">16:9 (Landscape)</option>
                                <option value="9:16">9:16 (Portrait)</option>
                            </select>
                        </div>

                        {/* Duration */}
                        <div>
                            <label className="block text-sm font-medium mb-2">Duration</label>
                            <select
                                value={duration}
                                onChange={(e) => setDuration(e.target.value)}
                                className="w-full p-2 bg-bg-primary border border-border rounded focus:border-accent outline-none"
                            >
                                <option value="10">10 Seconds</option>
                                <option value="15">15 Seconds</option>
                            </select>
                        </div>

                        {/* Size */}
                        <div>
                            <label className="block text-sm font-medium mb-2">Quality/Size</label>
                            <select
                                value={size}
                                onChange={(e) => setSize(e.target.value)}
                                className="w-full p-2 bg-bg-primary border border-border rounded focus:border-accent outline-none"
                            >
                                <option value="small">Standard (Small) - {isAdmin ? 'Free' : '25 Credits'}</option>
                                <option value="large">High (Large) - {isAdmin ? 'Free' : '50 Credits'}</option>
                            </select>
                        </div>
                    </div>

                    {error && (
                        <div className="bg-red-900/50 border border-red-500 text-red-200 p-3 rounded mb-4 text-sm">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading || !prompt.trim() || !canGenerate}
                        className={`btn w-full py-3 text-lg flex items-center justify-center gap-2 ${canGenerate ? 'btn-primary' : 'bg-gray-600 cursor-not-allowed'}`}
                    >
                        {loading ? (
                            <>
                                <Loader2 className="animate-spin" /> Generating...
                            </>
                        ) : !canGenerate ? (
                            <>
                                <ShieldOff /> Access Revoked
                            </>
                        ) : (
                            <>
                                <Sparkles /> Generate Video {isAdmin ? '' : `(${size === 'large' ? '50' : '25'} Credits)`}
                            </>
                        )}
                    </button>
                </form>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 text-center text-sm text-text-secondary">
                <div className="p-4 bg-bg-secondary rounded border border-border">
                    <div className="text-accent text-xl mb-2">1</div>
                    Enter a descriptive prompt
                </div>
                <div className="p-4 bg-bg-secondary rounded border border-border">
                    <div className="text-accent text-xl mb-2">2</div>
                    Customize settings & Image
                </div>
                <div className="p-4 bg-bg-secondary rounded border border-border">
                    <div className="text-accent text-xl mb-2">3</div>
                    AI generates your video
                </div>
            </div>
        </div>
    )
}
