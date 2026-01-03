import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { videoService } from '../services/grsai'
import { Play, Clock, AlertTriangle, Download } from 'lucide-react'

export default function VideoGallery() {
    const [videos, setVideos] = useState([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        fetchVideos()

        // Poll for pending videos
        const interval = setInterval(() => {
            const pendingVideos = videos.filter(v => v.status === 'pending')
            if (pendingVideos.length > 0) {
                checkPendingVideos(pendingVideos)
            }
        }, 5000)

        return () => clearInterval(interval)
    }, [videos.length]) // Re-setup interval if videos list changes length (e.g. initial load) - naive but works for now. 
    // Better: separate effect for polling.

    const fetchVideos = async () => {
        const { data, error } = await supabase
            .from('videos')
            .select('*')
            .order('created_at', { ascending: false })

        if (!error && data) {
            setVideos(data)
        }
        setLoading(false)
    }

    const checkPendingVideos = async (pendingVideos) => {
        for (const video of pendingVideos) {
            if (!video.task_id) {
                console.warn(`Video ${video.id} has no task_id, skipping poll.`)
                continue
            }
            try {
                console.log(`Checking status for task ${video.task_id}...`)
                const result = await videoService.getResult(video.task_id)
                console.log('Poll Result:', result)

                const status = result.data?.status
                const videoData = result.data

                // Update progress in local state for immediate feedback
                if (videoData?.progress !== undefined) {
                    setVideos(prev => prev.map(v =>
                        v.id === video.id ? { ...v, progress: videoData.progress } : v
                    ))
                }

                if (status === 'succeeded') {
                    // Update DB
                    // Docs say: results: [ { "url": "..." } ]
                    const videoUrl = videoData.results?.[0]?.url

                    await supabase
                        .from('videos')
                        .update({
                            status: 'completed',
                            video_url: videoUrl
                        })
                        .eq('id', video.id)

                    // Update local state
                    setVideos(prev => prev.map(v =>
                        v.id === video.id ? { ...v, status: 'completed', video_url: videoUrl } : v
                    ))
                } else if (status === 'failed') {
                    await supabase
                        .from('videos')
                        .update({ status: 'failed' })
                        .eq('id', video.id)

                    setVideos(prev => prev.map(v =>
                        v.id === video.id ? { ...v, status: 'failed' } : v
                    ))
                }
            } catch (err) {
                console.error('Error checking video status:', err)
            }
        }
    }

    if (loading) return <div className="text-center p-8">Loading history...</div>

    return (
        <div>
            <h2 className="text-2xl font-bold mb-6">Your Generated Videos</h2>

            {videos.length === 0 ? (
                <div className="text-center py-12 text-text-secondary bg-bg-secondary rounded border border-border">
                    <p>No videos generated yet.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {videos.map(video => (
                        <div key={video.id} className="card overflow-hidden flex flex-col">
                            <div className="aspect-video bg-black relative flex items-center justify-center">
                                {video.status === 'completed' ? (
                                    <video
                                        src={video.video_url}
                                        controls
                                        className="w-full h-full object-cover"
                                        poster={video.thumbnail_url /* if available */}
                                    />
                                ) : video.status === 'failed' ? (
                                    <div className="text-danger flex flex-col items-center">
                                        <AlertTriangle className="mb-2" />
                                        Failed
                                    </div>
                                ) : (
                                    <div className="text-accent flex flex-col items-center">
                                        <Clock className="animate-pulse mb-2" />
                                        Generating... {video.progress ? `${video.progress}%` : ''}
                                    </div>
                                )}
                            </div>

                            <div className="p-4 flex-1 flex flex-col">
                                <p className="text-sm text-text-secondary line-clamp-2 mb-4 flex-1" title={video.prompt}>
                                    {video.prompt}
                                </p>

                                <div className="flex justify-between items-center text-xs text-text-secondary">
                                    <span>{new Date(video.created_at).toLocaleDateString()}</span>
                                    {video.status === 'completed' && (
                                        <a
                                            href={video.video_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-accent hover:text-accent-hover flex items-center gap-1"
                                        >
                                            <Download className="w-3 h-3" /> Download
                                        </a>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
